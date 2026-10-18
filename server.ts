import "dotenv/config";
import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";

import puppeteer from 'puppeteer';

function decodeHtmlEntities(text: string): string {
  if (!text) return "";
  return String(text)
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, "\"")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    // Generic numeric character references (sotdb.gg uses these for decorative symbols, e.g.
    // "FIRE SALE &#X29C9;") — a fixed named-entity list above will never cover every one of these.
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

// Single canonical identity key used everywhere a commendation/achievement name needs to be
// matched or cached against another source (SoTDB scrapers, reward cache, session-diff logic).
// Decoding entities before stripping punctuation means it stays stable even if an individual
// scraper forgot to decode a given entity itself.
function canonicalKey(name?: string): string {
  return decodeHtmlEntities(String(name || "")).toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Tracks whether each startup SoTDB catalog sync has had a chance to run at least once (success
// or failure) since the server started. /api/sot-sync reports this so the client can know a sync
// response was served before the catalog caches were fully warm, instead of silently caching an
// incomplete merge as final.
const catalogSyncsComplete = {
  adventures: false,
  tallTales: false,
  creatorCrew: false,
  grades: false
};
function isCatalogReady(): boolean {
  return catalogSyncsComplete.adventures && catalogSyncsComplete.tallTales && catalogSyncsComplete.creatorCrew && catalogSyncsComplete.grades;
}

let browserInst: any = null;
let syncInterval: any = null;
let isAutoSyncing = false;

async function startAutoSync() {
  if (browserInst) {
    return { status: "already_running" };
  }
  try {
    console.log(`\x1b[36m[Server]\x1b[0m Launching Puppeteer browser for Auto-Sync...`);
    const PUPPETEER_DATA_DIR = path.join(SYSTEM_DIR, "puppeteer_profile");

    let browser = await puppeteer.launch({ 
      headless: true,
      defaultViewport: null,
      userDataDir: PUPPETEER_DATA_DIR,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    
    let page = await browser.newPage();
    console.log(`\x1b[36m[Server]\x1b[0m Navigating to Sea of Thieves profile (Headless Check)...`);
    await page.goto('https://www.seaofthieves.com/profile/overview', { waitUntil: 'networkidle2' });

    let isLoggedIn = await page.evaluate(async () => {
      try {
        const res = await fetch('/api/profilev2/balance');
        return res.ok;
      } catch(e) {
        return !!document.querySelector(".pirate-balance__gamertag") || !!document.querySelector(".username");
      }
    });

    if (!isLoggedIn) {
      console.log(`\x1b[36m[Server]\x1b[0m Not logged in. Closing headless browser and opening visible browser for login...`);
      await browser.close();

      browser = await puppeteer.launch({ 
        headless: false,
        defaultViewport: null,
        userDataDir: PUPPETEER_DATA_DIR,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
      page = await browser.newPage();
      await page.goto('https://www.seaofthieves.com/profile/overview');
      
      console.log(`\x1b[36m[Server]\x1b[0m Browser opened! Please log in to your Microsoft account.`);
      console.log(`\x1b[36m[Server]\x1b[0m Waiting for manual login...`);
      
      let loggedIn = false;
      let checkCount = 0;
      while (!loggedIn && checkCount < 60) {
        await new Promise(r => setTimeout(r, 5000));
        checkCount++;
        try {
          if (browser.connected || (browser as any).isConnected?.()) {
            loggedIn = await page.evaluate(async () => {
              try {
                const res = await fetch('/api/profilev2/balance');
                return res.ok;
              } catch(e) {
                return !!document.querySelector(".pirate-balance__gamertag") || !!document.querySelector(".username") || !!document.querySelector("img[alt*='avatar']");
              }
            });
          } else {
            break;
          }
        } catch(e) {
          
        }
      }
      
      if (!loggedIn) {
        await browser.close().catch(()=>{});
        return { status: "error", message: "Login timed out after 5 minutes or browser closed." };
      }
      
      console.log(`\x1b[36m[Server]\x1b[0m Login detected! Converting to headless mode...`);
      await browser.close();

      browser = await puppeteer.launch({ 
        headless: true,
        defaultViewport: null,
        userDataDir: PUPPETEER_DATA_DIR,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
      page = await browser.newPage();
      await page.goto('https://www.seaofthieves.com/profile/overview');
    } else {
      console.log(`\x1b[36m[Server]\x1b[0m Found existing valid login session. Proceeding in headless mode.`);
    }

    browserInst = browser;
    isAutoSyncing = true;

    browser.on('disconnected', () => {
      console.log(`\x1b[36m[Server]\x1b[0m Puppeteer browser disconnected. Stopping auto-sync.`);
      stopAutoSync();
    });

    const config = getCustomSettings();
    const intervalMinutes = config.autoSync?.intervalMinutes || 5;
    console.log(`\x1b[36m[Server]\x1b[0m Starting ${intervalMinutes}-minute auto-sync interval...`);
    
    await performSync(page);
    
    syncInterval = setInterval(() => {
      if (browserInst) {
        performSync(page);
      }
    }, intervalMinutes * 60 * 1000);

    return { status: "started" };
  } catch (err) {
    console.error("[Server] Auto-Sync error:", err);
    return { status: "error", message: String(err) };
  }
}

function stopAutoSync() {
  if (syncInterval) clearInterval(syncInterval);
  isAutoSyncing = false;
  if (browserInst) {
    browserInst.close().catch(() => {});
    browserInst = null;
  }
  return { status: "stopped" };
}

async function performSync(page: any) {
  try {
    const data = await page.evaluate(async () => {
      const epl = ["achievements", "balance", "captaincy", "chest", "flameheart", "overview", "piratelord", "reputation", "seasons-progress"];
      const gamertag = document.querySelector(".pirate-balance__gamertag")?.textContent || document.querySelector(".username")?.textContent || "Pirate";
      const avatarImg = document.querySelector(".pirate-balance__avatar img") || document.querySelector(".avatar img") || document.querySelector("img[alt*='avatar']");
      const avatarUrl = avatarImg ? avatarImg.getAttribute("src") : "";
      const payload: any = { v: 2, gamertag, avatarUrl };
      const lm = window.location.href.match(/^https:\/\/www\.seaofthieves\.com\/(?:([a-zA-Z\-_]+)\/)?profile\/overview/);
      if (lm && lm[1]) payload.locale = lm[1];
      await Promise.all(epl.map(async (ep) => {
        try {
          const url = `https://www.seaofthieves.com/api/${ep.includes("/") ? ep : `profilev2/${ep}`}?_=${Date.now()}`;
          const res = await fetch(url, { cache: "no-store" });
          if (res.ok) {
            const text = await res.text();
            if (text && text.trim().startsWith("{") || text.trim().startsWith("[")) {
               payload[ep] = JSON.parse(text);
            } else {
               console.log("[Auto-Sync] Received non-JSON response for " + ep);
            }
          }
        } catch(e) {
          console.log("[Auto-Sync] Failed to fetch " + ep + ": " + e);
        }
      }));
      return payload;
    });
    if (data && Object.keys(data).length > 2) {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(PIRATE_PROFILE_FILE, JSON.stringify(data, null, 2));
      console.log(`\x1b[34m[Auto-Sync]\x1b[0m Successfully pulled and saved Sea of Thieves profile data for ${data.gamertag} at ${new Date().toLocaleTimeString()}`);
    } else {
      console.log(`\x1b[34m[Auto-Sync]\x1b[0m Failed to pull full data. User may not be logged in or cookies expired.`);
    }
  } catch (err) {
    console.error("[Auto-Sync] Auto-sync error:", err);
  }
}

import { createServer as createViteServer } from "vite";

const PORT = parseInt(process.env.PORT || "3000", 10);
const DATA_DIR = path.join(process.cwd(), "data");
const SETTINGS_DIR = path.join(DATA_DIR, "settings");
const USER_STATE_DIR = path.join(DATA_DIR, "user-state");
const GAME_DATA_DIR = path.join(DATA_DIR, "game-data");
const SYSTEM_DIR = path.join(DATA_DIR, "system");

[DATA_DIR, SETTINGS_DIR, USER_STATE_DIR, GAME_DATA_DIR, SYSTEM_DIR, 
 path.join(GAME_DATA_DIR, "calendar"), 
 path.join(GAME_DATA_DIR, "commendations"), 
 path.join(GAME_DATA_DIR, "sotdb"), 
 path.join(SYSTEM_DIR, "attachments"), 
 path.join(SYSTEM_DIR, "puppeteer_profile")
].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const CUSTOM_SETTINGS_FILE = path.join(SETTINGS_DIR, "custom-settings.json");

function getCustomSettings() {
  if (fs.existsSync(CUSTOM_SETTINGS_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(CUSTOM_SETTINGS_FILE, 'utf-8'));
    } catch {
      return { autoSync: { autoStart: false, intervalMinutes: 15 } };
    }
  }
  return { autoSync: { autoStart: false, intervalMinutes: 15 } };
}

function setCustomSettings(settings: any) {
  fs.writeFileSync(CUSTOM_SETTINGS_FILE, JSON.stringify(settings, null, 2));
  const autoStart = settings.autoSync?.autoStart || false;
  const intervalMinutes = settings.autoSync?.intervalMinutes || 15;
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = setInterval(async () => {
      if (browserInst) {
        try {
          const pages = await browserInst.pages();
          if (pages.length > 0) {
            performSync(pages[0]);
          }
        } catch (e) {}
      }
    }, intervalMinutes * 60 * 1000);
  }
}

const PIRATE_PROFILE_FILE = path.join(USER_STATE_DIR, "pirate-profile.json");
const USER_DATA_FILE = path.join(USER_STATE_DIR, "user-data.json");
const CALENDAR_FILE = path.join(GAME_DATA_DIR, "calendar", "calendar-events.json");

async function scrapeCalendarEvents(forceRefresh = false) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(CALENDAR_FILE)) {
    try {
      const stats = fs.statSync(CALENDAR_FILE);
      const ageMs = Date.now() - stats.mtimeMs;

      if (!forceRefresh && ageMs < 60 * 1000) {
        const cached = JSON.parse(fs.readFileSync(CALENDAR_FILE, "utf-8"));
        if (Array.isArray(cached) && cached.length > 0) {

          return cached;
        }
      }

      if (!forceRefresh && ageMs < 7 * 86400000) {
        const cached = JSON.parse(fs.readFileSync(CALENDAR_FILE, "utf-8"));
        if (Array.isArray(cached) && cached.length > 0) {
          console.log(`\x1b[93m[Calendar]\x1b[0m Serving ${cached.length} cached calendar events (age: ${Math.round(ageMs/86400000)} days).`);
          return cached;
        }
      }
    } catch (e) {
      console.warn("[Calendar] Failed reading cached calendar file:", e);
    }
  }

  console.log(`\x1b[93m[Calendar]\x1b[0m Scraping Rare Thief Calendar...`);
  let browser = null;
  try {
    const calId = "c_10fomfvgafp5atjgb2t8i190i4@group.calendar.google.com";
    const apiKey = "AIzaSyAGMA7x4YMgXyEo1SvStY8Rm0x0jOj8AgI";
    const now = new Date();
    const timeMin = new Date(now.valueOf() - 45 * 86400000).toISOString();
    const timeMax = new Date(now.valueOf() + 120 * 86400000).toISOString();
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events?key=${apiKey}&timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true&maxResults=250&orderBy=startTime`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    const events = (data.items || []).map((item: any) => {
      const start = item.start?.dateTime || item.start?.date;
      const end = item.end?.dateTime || item.end?.date;
      let desc = item.description || "";
      desc = desc.replace(/<html-blob>/g, "").replace(/<\/html-blob>/g, "");
      const parts = desc.split("||EVENT_INFO||");
      let rawDesc = parts[0] || "";
      const imgMatch = rawDesc.match(/<img[^>]+src="([^">]+)"/);
      let imageUrl = imgMatch ? imgMatch[1] : null;

      if (!imageUrl) {
        const hrefMatch = rawDesc.match(/<a[^>]+href="([^">]+(png|jpg|jpeg|gif|webp))"/i);
        if (hrefMatch) imageUrl = hrefMatch[1];
      }
      let cleanDesc = rawDesc
        .replace(/<a[^>]+href="([^">]+)"[^>]*>(.*?)<\/a>/gi, "[$2]($1)")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]*>?/gm, "")
        .trim();

      cleanDesc = cleanDesc.replace(/\n{3,}/g, "\n\n");
      let extraInfo: any = {};
      if (parts[1]) {
        try {
          extraInfo = JSON.parse(parts[1]);
        } catch (e) {}
      }

      let parsedLink = null;
      const allLinks = [...rawDesc.matchAll(/<a[^>]+href="([^">]+)"/gi)];
      for (const m of allLinks) {
          if (!m[1].match(/\.(png|jpg|jpeg|gif|webp)$/i)) {
              parsedLink = m[1];
              break;
          }
      }

      return {
        id: item.id,
        title: item.summary || "Sea of Thieves Event",
        summary: item.summary,
        start,
        end,
        description: cleanDesc,
        imageUrl,
        type: extraInfo.type || "In-Game Event",
        link: parsedLink || extraInfo.link || item.htmlLink || "https://calendar.seaofthieves.rarethief.com/"
      };
    });

    console.log(`\x1b[93m[Calendar]\x1b[0m Successfully parsed ${events.length} events from Rare Thief Calendar.`);
    if (events && events.length > 0) {
      fs.writeFileSync(CALENDAR_FILE, JSON.stringify(events, null, 2));
    }
    return events;
  } catch (err) {
    console.error("[Calendar] Error scraping calendar events:", err);
    if (fs.existsSync(CALENDAR_FILE)) {
      try {
        return JSON.parse(fs.readFileSync(CALENDAR_FILE, "utf-8"));
      } catch (e) {}
    }
    return [];
  }
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DEFAULT_STATE = {
  dailyGoals: [
    { id: "g1", text: "Dig up 3 Gold Hoarder Chests", completed: false, createdAt: new Date().toISOString() },
    { id: "g2", text: "Turn in 2 Stronghold Skulls", completed: false, createdAt: new Date().toISOString() },
    { id: "g3", text: "Deliver 5 Cargo Crates intact", completed: false, createdAt: new Date().toISOString() }
  ],
  pinnedAchievements: [],
  customGoals: [],
  notes: "Don't forget to raise the Emissary flag before voting on voyages!",
  sessionActive: false,
  sessionStartTime: "",
  baselineSnapshot: null,
  sessionHistory: []
};

if (!fs.existsSync(USER_DATA_FILE)) {
  const OLD_TRACKER_FILE = path.join(USER_STATE_DIR, "session-tracker.json");
  if (fs.existsSync(OLD_TRACKER_FILE)) {
    fs.renameSync(OLD_TRACKER_FILE, USER_DATA_FILE);
  } else {
    fs.writeFileSync(USER_DATA_FILE, JSON.stringify(DEFAULT_STATE, null, 2), "utf8");
  }
}

let adventuresAtSeaCache: any[] = [];

const ADVENTURES_FILE = path.join(GAME_DATA_DIR, "commendations", "adventures-at-sea.json");
async function syncAdventuresAtSea(forceRefresh = false) {
  if (fs.existsSync(ADVENTURES_FILE) && !forceRefresh) {
    try {
      const stats = fs.statSync(ADVENTURES_FILE);
      if (Date.now() - stats.mtimeMs < 7 * 86400000) {
        adventuresAtSeaCache = JSON.parse(fs.readFileSync(ADVENTURES_FILE, "utf8"));
        console.log(`\x1b[33m[SoTDB]\x1b[0m Loaded ${adventuresAtSeaCache.length} Adventures at Sea from cache (age: ${Math.round((Date.now() - stats.mtimeMs) / 86400000)} days).`);
        return;
      }
    } catch(e) {}
  }
  try {
    console.log(`\x1b[33m[SoTDB]\x1b[0m Starting automated sync of Adventures at Sea from sotdb.gg...`);
    const res = await fetch("https://sotdb.gg/category/10/adventures-at-sea/");
    const html = await res.text();
    const catRegex = /<a href="(\/category\/(\d+)\/([^"]+))"/g;
    let match;
    let categories: any[] = [];
    while ((match = catRegex.exec(html)) !== null) {
      categories.push({ url: match[1], id: parseInt(match[2], 10), slug: match[3] });
    }
    categories = categories.filter((v,i,a)=>a.findIndex(t=>(t.id === v.id))===i);
    categories.reverse();
    
    let allCommendations: any[] = [];

    for (const cat of categories) {
      const subCatName = cat.slug.replace(/\//g, "").split("-").map((w: any) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
      try {
        const catRes = await fetch(`https://sotdb.gg${cat.url}?view=cards`);
        if (!catRes.ok) continue;
        const catHtml = await catRes.text();
        const cards = catHtml.split('<div class="commendation-card card"').slice(1);
        for (const card of cards) {
          const nameRegex = /<h2[^>]*>(.*?)<\/h2>/is;
          const cMatch = nameRegex.exec(card);
          if (cMatch) {
            let cleanName = cMatch[1].replace(/<[^>]*>/g, "").replace(/&#x27;/gi, "'").replace(/&#39;/gi, "'").replace(/&quot;/gi, "\"").replace(/&amp;/gi, "&").trim();
            if (cleanName.toLowerCase().endsWith(" commendation")) {
              cleanName = cleanName.substring(0, cleanName.length - 13).trim();
            }
            if (cleanName) {
              const imgMatch = card.match(/<img[^>]*src=["']([^"']+)["']/i);
              let image = imgMatch ? imgMatch[1].trim() : "";
              if (image && !image.startsWith("http")) image = "https://sotdb.gg" + image;
              
              const descMatch = card.match(/<p><em>(.*?)<\/em><\/p>/is);
              let description = descMatch ? descMatch[1].replace(/<[^>]*>/g, "").replace(/&#x27;/gi, "'").replace(/&#39;/gi, "'").replace(/&quot;/gi, "\"").replace(/&amp;/gi, "&").trim() : "";
              
              const reqMatch = card.match(/<strong>Total Required:<\/strong>\s*([\d,]+)/i);
              let target = 1;
              if (reqMatch) {
                target = parseInt(reqMatch[1].replace(/,/g, ""), 10) || 1;
              }
              
              const uniqueId = canonicalKey(cleanName);

              allCommendations.push({
                id: uniqueId,
                name: cleanName,
                description: description,
                progress: 0,
                maxProgress: target,
                completed: false,
                subCategory: subCatName,
                faction: "Adventures at Sea",
                isCommendation: true,
                image: image,
                grades: [],
                rewardItems: []
              });

          const rewardRegex = /<a href="\/cosmetic\/\d+\/"[^>]*>.*?<img src="([^"]+)"[^>]*>.*?<p>(.*?)<\/p>.*?<\/a>/gis;
          let rm;
          while ((rm = rewardRegex.exec(card)) !== null) {
            let img = rm[1].trim();
            if (img && !img.startsWith("http")) img = "https://sotdb.gg" + img;
            allCommendations[allCommendations.length - 1].rewardItems.push({
               type: "cosmetic",
               name: rm[2].trim(),
               image: img
            });
          }

            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch category:", cat.url, err);
      }
    }
    
    adventuresAtSeaCache = allCommendations;
    fs.writeFileSync(ADVENTURES_FILE, JSON.stringify(adventuresAtSeaCache, null, 2));
    console.log(`\x1b[33m[SoTDB]\x1b[0m Successfully synced ${categories.length} Adventures at Sea categories with ${allCommendations.length} commendations.`);
  } catch (err) {
    console.error("Failed to sync Adventures at Sea:", err);
  }
}

setTimeout(() => { syncAdventuresAtSea().finally(() => { catalogSyncsComplete.adventures = true; }); }, 1000);


let tallTalesCache: any[] = [];

const TALL_TALES_FILE = path.join(GAME_DATA_DIR, "commendations", "tall-tales.json");
async function syncTallTales(forceRefresh = false) {
  if (fs.existsSync(TALL_TALES_FILE) && !forceRefresh) {
    try {
      const stats = fs.statSync(TALL_TALES_FILE);
      if (Date.now() - stats.mtimeMs < 7 * 86400000) {
        tallTalesCache = JSON.parse(fs.readFileSync(TALL_TALES_FILE, "utf8"));
        console.log(`\x1b[33m[SoTDB]\x1b[0m Loaded ${tallTalesCache.length} Tall Tales from cache (age: ${Math.round((Date.now() - stats.mtimeMs) / 86400000)} days).`);
        return;
      }
    } catch(e) {}
  }
  try {
    console.log(`\x1b[33m[SoTDB]\x1b[0m Starting automated sync of Tall Tales from sotdb.gg...`);
    const mainHtml = await (await fetch('https://sotdb.gg/category/8/tall-tales/?view=details')).text();
    const catRegex = /<a href="(\/category\/\d+\/[^"]+)"/g;
    let matches = [...mainHtml.matchAll(catRegex)];
    let allCommendations: any[] = [];

    for (const match of matches) {
      const catUrl = match[1];
      let rawCatName = catUrl.replace(/\/category\/\d+\//, '').replace(/\//g, '').split('-').map((w: any) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      let catName = rawCatName;
      if (rawCatName.includes("Maiden Voyage")) catName = "The Maiden Voyage";
      if (rawCatName.includes("Shores Of Gold") || rawCatName.includes("Shores of Gold")) catName = "The Shores of Gold";
      if (rawCatName.includes("Ashen Age")) catName = "The Ashen Age";
      if (rawCatName.includes("Pirates Life") || rawCatName.includes("Pirate's Life")) catName = "A Pirate's Life";
      if (rawCatName.includes("Legend Of Monkey Island") || rawCatName.includes("Legend of Monkey Island")) catName = "The Legend of Monkey Island";
      
      const subHtml = await (await fetch('https://sotdb.gg' + catUrl + '?view=details')).text();
      const subMatches = [...subHtml.matchAll(/<a href="(\/category\/\d+\/[^"]+)"[^>]*>\s*<img[^>]*alt="([^"]+) icon"/gis)].filter(m => m[1] !== '/category/8/');
      
      const parseCards = (cardsHtml: any, subCatName: string) => {
        const cards = cardsHtml.split('<div class="commendation-card card"').slice(1);
        for (const card of cards) {
           const cMatch = /<h2[^>]*>(.*?)<\/h2>/is.exec(card);
           if (cMatch) {
             let cleanName = cMatch[1].replace(/<[^>]*>/g, "").replace(/&#x27;/gi, "'").replace(/&#39;/gi, "'").replace(/&quot;/gi, "\"").replace(/&amp;/gi, "&").trim();
             if (cleanName.toLowerCase().endsWith(" commendation")) {
               cleanName = cleanName.substring(0, cleanName.length - 13).trim();
             }
             if (cleanName) {
               const imgMatch = card.match(/<img[^>]*src=["']([^"']+)["']/i);
               let image = imgMatch ? imgMatch[1].trim() : "";
               if (image && !image.startsWith("http")) image = "https://sotdb.gg" + image;
               
               const descMatch = card.match(/<p><em>(.*?)<\/em><\/p>/is);
               let description = descMatch ? descMatch[1].replace(/<[^>]*>/g, "").replace(/&#x27;/gi, "'").replace(/&#39;/gi, "'").replace(/&quot;/gi, "\"").replace(/&amp;/gi, "&").trim() : "";
               
               const reqMatch = card.match(/<strong>Total Required:<\/strong>\s*([\d,]+)/i);
               let target = 1;
               if (reqMatch) {
                 target = parseInt(reqMatch[1].replace(/,/g, ""), 10) || 1;
               }
               const uniqueId = canonicalKey(cleanName);

               allCommendations.push({
                 id: uniqueId,
                 name: cleanName,
                 description: description,
                 progress: 0,
                 maxProgress: target,
                 completed: false,
                 subCategory: subCatName,
                 tallTaleGroup: catName,
                 faction: "Tall Tales",
                 isCommendation: true,
                 image: image,
                 grades: [],
                 rewardItems: []
               });

          const rewardRegex = /<a href="\/cosmetic\/\d+\/"[^>]*>.*?<img src="([^"]+)"[^>]*>.*?<p>(.*?)<\/p>.*?<\/a>/gis;
          let rm;
          while ((rm = rewardRegex.exec(card)) !== null) {
            let img = rm[1].trim();
            if (img && !img.startsWith("http")) img = "https://sotdb.gg" + img;
            allCommendations[allCommendations.length - 1].rewardItems.push({
               type: "cosmetic",
               name: rm[2].trim(),
               image: img
            });
          }

             }
           }
        }
      };

      if (subMatches.length > 0) {
        for (const subMatch of subMatches) {
          const grandUrl = subMatch[1];
          let grandName = subMatch[2].replace(/&#x27;/gi, "'").replace(/&#39;/gi, "'").replace(/&quot;/gi, "\"").replace(/&amp;/gi, "&").trim();
          const grandHtml = await (await fetch('https://sotdb.gg' + grandUrl + '?view=cards')).text();
          parseCards(grandHtml, grandName);
        }
      } else {
        const cardsHtml = await (await fetch('https://sotdb.gg' + catUrl + '?view=cards')).text();
        parseCards(cardsHtml, catName);
      }
    }
    
    tallTalesCache = allCommendations.filter(c => !c.name.toLowerCase().includes("sailor of the shores of gold"));
    fs.writeFileSync(TALL_TALES_FILE, JSON.stringify(tallTalesCache, null, 2));
    console.log(`\x1b[33m[SoTDB]\x1b[0m Successfully synced ${tallTalesCache.length} Tall Tales commendations.`);
  } catch (err) {
    console.error("Failed to sync Tall Tales:", err);
  }
}

let creatorCrewCache: any[] = [];

const CREATOR_CREW_FILE = path.join(GAME_DATA_DIR, "commendations", "creator-crew.json");
async function syncCreatorCrew(forceRefresh = false) {
  if (fs.existsSync(CREATOR_CREW_FILE) && !forceRefresh) {
    try {
      const stats = fs.statSync(CREATOR_CREW_FILE);
      if (Date.now() - stats.mtimeMs < 7 * 86400000) {
        creatorCrewCache = JSON.parse(fs.readFileSync(CREATOR_CREW_FILE, "utf8"));
        console.log(`\x1b[33m[SoTDB]\x1b[0m Loaded ${creatorCrewCache.length} Creator Crew commendations from cache (age: ${Math.round((Date.now() - stats.mtimeMs) / 86400000)} days).`);
        return;
      }
    } catch(e) {}
  }
  try {
    console.log(`\x1b[33m[SoTDB]\x1b[0m Starting automated sync of Creator Crew from sotdb.gg...`);
    const mainHtml = await (await fetch('https://sotdb.gg/category/14/creator-crew/?view=cards')).text();
    let allCommendations: any[] = [];
    
    const cards = mainHtml.split('<div class="commendation-card card"').slice(1);
    for (const card of cards) {
      const nameRegex = /<h2[^>]*>(.*?)<\/h2>/is;
      const cMatch = nameRegex.exec(card);
      if (cMatch) {
        let cleanName = cMatch[1].replace(/<[^>]*>/g, "").replace(/&#x27;/gi, "'").replace(/&#39;/gi, "'").replace(/&amp;/gi, "&").trim();
        if (cleanName.toLowerCase().endsWith(" commendation")) {
          cleanName = cleanName.substring(0, cleanName.length - 13).trim();
        }
        if (cleanName) {
          const imgMatch = card.match(/<img[^>]*src=["']([^"']+)["']/i);
          let image = imgMatch ? imgMatch[1].trim() : "";
          if (image && !image.startsWith("http")) image = "https://sotdb.gg" + image;
          
          const descMatch = card.match(/<p><em>(.*?)<\/em><\/p>/is);
          let description = descMatch ? descMatch[1].replace(/<[^>]*>/g, "").trim() : "";
          
          const reqMatch = card.match(/<strong>Total Required:<\/strong>\s*([\d,]+)/i);
          let target = 1;
          if (reqMatch) {
            target = parseInt(reqMatch[1].replace(/,/g, ""), 10) || 1;
          }
          const uniqueId = canonicalKey(cleanName);
          allCommendations.push({
            id: uniqueId,
            name: cleanName,
            description: description,
            progress: 0,
            maxProgress: target,
            completed: false,
            faction: "Creator Crew",
            isCommendation: true,
            image: image,
            grades: [],
            rewardItems: []
          });

          const rewardRegex = /<a href="\/cosmetic\/\d+\/"[^>]*>.*?<img src="([^"]+)"[^>]*>.*?<p>(.*?)<\/p>.*?<\/a>/gis;
          let rm;
          while ((rm = rewardRegex.exec(card)) !== null) {
            let img = rm[1].trim();
            if (img && !img.startsWith("http")) img = "https://sotdb.gg" + img;
            allCommendations[allCommendations.length - 1].rewardItems.push({
               type: "cosmetic",
               name: rm[2].trim(),
               image: img
            });
          }

        }
      }
    }
    creatorCrewCache = allCommendations;
    fs.writeFileSync(CREATOR_CREW_FILE, JSON.stringify(creatorCrewCache, null, 2));
    console.log(`\x1b[33m[SoTDB]\x1b[0m Successfully synced ${allCommendations.length} Creator Crew commendations.`);
  } catch (err) {
    console.error("Failed to sync Creator Crew:", err);
  }
}

setTimeout(() => { syncCreatorCrew().finally(() => { catalogSyncsComplete.creatorCrew = true; }); }, 2000);
setTimeout(() => { syncTallTales().finally(() => { catalogSyncsComplete.tallTales = true; }); }, 1500);


setTimeout(() => { syncAllCommendationGradesFromSotdb().finally(() => { catalogSyncsComplete.grades = true; }); }, 5000);

const MOCK_SOT_DATA = {
  pirateName: "Pirate",
  pirateTitle: "Sailor",
  avatarUrl: "https://compass.xboxlive.com/assets/26/dc/26dc31db-a14a-4e20-b8f3-8f0a6d053272.png?n=SOT_Avatar_8.png", 
  stats: {
    gold: 0,
    doubloons: 0,
    ancientCoins: 0,
    treasureSold: 0,
    provisionsEaten: 0,
    repairsMade: 0,
    trapsDisarmed: 0,
    skeletonsKilled: 0,
    enemyMimicked: 0
  },
  factions: [
    { id: "gold_hoarders", name: "Gold Hoarders", level: 1, xp: 0, rank: "Gold Hoarder", motto: "For Gold and Glory!", color: "from-amber-600 to-yellow-500", icon: "Coins", distinction: 0, maxLevel: 100 },
    { id: "order_of_souls", name: "Order of Souls", level: 1, xp: 0, rank: "Mystic", motto: "Omniscience Through Omens.", color: "from-purple-800 to-indigo-900", icon: "Skull", distinction: 0, maxLevel: 100 },
    { id: "merchant_alliance", name: "Merchant Alliance", level: 1, xp: 0, rank: "Merchant Cadet", motto: "Safe travels, swift sales!", color: "from-blue-600 to-cyan-500", icon: "Compass", distinction: 0, maxLevel: 100 },
    { id: "reapers_bones", name: "Reaper's Bones", level: 1, xp: 0, rank: "Follower", motto: "Be More Pirate!", color: "from-red-800 to-amber-900", icon: "Flame", distinction: 0, maxLevel: 100 },
    { id: "athenas_fortune", name: "Athena's Fortune", level: 1, xp: 0, rank: "Pirate Legend", motto: "We Shall Sail Together.", color: "from-emerald-700 to-teal-500", icon: "Crown", distinction: 0, maxLevel: 100 },
    { id: "hunters_call", name: "The Hunter's Call", level: 1, xp: 0, rank: "Novice Hunter", motto: "Freshly caught, finely cooked!", color: "from-blue-800 to-emerald-950", icon: "Fish", distinction: 0, maxLevel: 100 },
    { id: "guardians_of_fortune", name: "Guardians of Fortune", level: 1, xp: 0, rank: "Defender", motto: "For the Pirate Lord!", color: "from-blue-500 to-blue-800", icon: "Shield", distinction: 0, maxLevel: 100 },
    { id: "servants_of_the_flame", name: "Servants of the Flame", level: 1, xp: 0, rank: "Servant", motto: "For the Flame!", color: "from-orange-500 to-red-600", icon: "Swords", distinction: 0, maxLevel: 100 },
    { id: "guilds", name: "Guilds", level: 1, xp: 0, rank: "Sailor", motto: "Strength in numbers.", color: "from-gray-500 to-gray-700", icon: "Users", distinction: 0, maxLevel: 100 }
  ],
  achievements: [] as any[]
};
try {
  if (fs.existsSync(PIRATE_PROFILE_FILE)) {
    // We don't need mockOverride, the import data is loaded dynamically when needed.
  }
} catch (e) {}

const SOTDB_MILESTONES_FILE = path.join(GAME_DATA_DIR, "sotdb", "milestones.json");
const sotdbMilestonesSet = new Set<string>([
  "pirate milestones", "ship milestones", "the gold seeker", "the voyager",
  "the emissary", "the hunter", "the feared", "the rogue", "the ill-fated",
  "the guardian", "the servant", "the captain", "gold earned", "doubloons earned",
  "ancient coins earned", "nautical miles sailed", "days at sea", "islands visited",
  "provisions eaten", "provisions cooked", "fish caught", "krakens defeated",
  "megalodons defeated", "skeleton ships defeated", "skeletons defeated",
  "sea forts conquered", "ghost ships defeated", "phantoms defeated",
  "cannons fired", "damage repaired", "shanties played", "grogs poured",
  "minutes spent sleeping", "minutes spent sitting", "minutes spent in storms",
  "minutes spent in fires", "rowboats moored", "sirens defeated",
  "ocean crawlers defeated", "bounties completed", "cargo runs completed",
  "captains defeated", "tall tales completed", "emissary value earned",
  "gold earned as an emissary", "treasures sold", "treasure sold"
]);

if (fs.existsSync(SOTDB_MILESTONES_FILE)) {
  try {
    const cached = JSON.parse(fs.readFileSync(SOTDB_MILESTONES_FILE, "utf-8"));
    if (Array.isArray(cached)) {
      cached.forEach(m => sotdbMilestonesSet.add(m.toLowerCase().trim()));
    }
  } catch (err) {
    console.error("Error reading cached SoTDB milestones:", err);
  }
}

async function scrapeSotdbMilestonesOnStartup(forceRefresh = false) {
  if (fs.existsSync(SOTDB_MILESTONES_FILE) && !forceRefresh) {
    try {
      const stats = fs.statSync(SOTDB_MILESTONES_FILE);
      if (Date.now() - stats.mtimeMs < 7 * 86400000) {
        console.log(`\x1b[33m[SoTDB]\x1b[0m Using cached SoTDB milestones (age: ${Math.round((Date.now() - stats.mtimeMs) / 86400000)} days).`);
        return;
      }
    } catch(e) {}
  }
  console.log(`\x1b[33m[SoTDB]\x1b[0m Scraping milestones on startup from https://sotdb.gg/category/85/milestones/?view=cards...`);
  try {
    const rootUrl = "https://sotdb.gg/category/85/milestones/?view=cards";
    const res = await fetch(rootUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }
    });
    if (res.ok) {
      const html = await res.text();
      const titleMatches = html.match(/<h[34][^>]*>(.*?)<\/h[34]>/gi) || [];
      for (const t of titleMatches) {
        const clean = t.replace(/<[^>]+>/g, "").trim().toLowerCase();
        if (clean && !clean.includes("sotdb") && !clean.includes("category")) {
          sotdbMilestonesSet.add(clean);
        }
      }

      const subcatMatches = html.match(/\/category\/\d+\/[a-z0-9-]+/gi) || [];
      const uniqueSubcats = Array.from(new Set(subcatMatches)).slice(0, 12);

      for (const sub of uniqueSubcats) {
        try {
          const subRes = await fetch(`https://sotdb.gg${sub}`, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }
          });
          if (subRes.ok) {
            const subHtml = await subRes.text();
            const subTitles = subHtml.match(/<h[34][^>]*>(.*?)<\/h[34]>/gi) || [];
            for (const st of subTitles) {
              const clean = st.replace(/<[^>]+>/g, "").trim().toLowerCase();
              if (clean && !clean.includes("sotdb") && !clean.includes("category")) {
                sotdbMilestonesSet.add(clean);
              }
            }
          }
        } catch {

        }
      }

      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(SOTDB_MILESTONES_FILE, JSON.stringify(Array.from(sotdbMilestonesSet)), "utf-8");
      console.log(`\x1b[33m[SoTDB]\x1b[0m Milestones startup check complete. ${sotdbMilestonesSet.size} milestone titles indexed.`);
    }
  } catch (err: any) {
    console.warn("[SoTDB] Could not scrape SoTDB milestones live, using fallback/cached set:", err.message);
  }
}

function isSotdbMilestone(name?: string, id?: string, faction?: string): boolean {
  const n = (name || "").toLowerCase().trim();
  const i = (id || "").toLowerCase().trim();
  const f = (faction || "").toLowerCase().trim();

  if (!n) return false;
  if (n.includes("milestone") || i.includes("milestone") || f.includes("milestone")) return true;
  if (sotdbMilestonesSet.has(n)) return true;

  if (f === "general" || f === "" || f.includes("milestone")) {
    for (const mName of sotdbMilestonesSet) {
      if (mName.length > 3 && n === mName) return true;
    }
  }
  return false;
}

const sotdbRewardsCache = new Map<string, any>();
const SOTDB_REWARDS_CACHE_FILE = path.join(GAME_DATA_DIR, "sotdb", "rewards-cache.json");

if (fs.existsSync(SOTDB_REWARDS_CACHE_FILE)) {
  try {
    const raw = fs.readFileSync(SOTDB_REWARDS_CACHE_FILE, "utf-8");
    const json = JSON.parse(raw);
    Object.keys(json).forEach((k) => sotdbRewardsCache.set(k, json[k]));
  } catch (err) {
    console.error("Error reading sotdb-rewards-cache.json:", err);
  }
}

function saveSotdbRewardsCache() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const obj: Record<string, any> = {};
    sotdbRewardsCache.forEach((v, k) => {
      obj[k] = v;
    });
    fs.writeFileSync(SOTDB_REWARDS_CACHE_FILE, JSON.stringify(obj, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving sotdb-rewards-cache.json:", err);
  }
}

async function scrapeSotdbRewards(query: string) {
  // Must use the same canonical key scheme as syncAllCommendationGradesFromSotdb's bulk
  // crawl below — otherwise this lazy per-item lookup (used by the lightbox modal) and the
  // bulk-synced cache (used by the ledger grid) read/write effectively different keyspaces
  // for the same commendation, which is why reward/grade data looked inconsistent between them.
  const normalizedKey = canonicalKey(query);
  if (sotdbRewardsCache.has(normalizedKey)) {
    return sotdbRewardsCache.get(normalizedKey);
  }

  const searchUrl = `https://sotdb.gg/search/?q=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(searchUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }
    });
    if (!res.ok) {
      throw new Error(`SoTDB search returned HTTP ${res.status}`);
    }
    const html = await res.text();
    const cards = html.split('<div class="commendation-card card"');

    let foundCosmetics: any[] = [];
    let foundGrades: any[] = [];
    let foundDescription: string | null = null;

    for (let i = 1; i < cards.length; i++) {
      const cardHtml = cards[i];
      const titleMatch = cardHtml.match(/<h2[^>]*>(.*?)<\/h2>/s);
      const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, "").trim() : "";

      const cosRegex = /<a href=["'](\/cosmetic\/\d+\/?)["'] class=["']cosmetic-item["'][\s\S]*?<\/a>/gi;
      let match;
      const cosmetics: any[] = [];
      while ((match = cosRegex.exec(cardHtml)) !== null) {
        const cosBlock = match[0];
        const imgMatch = cosBlock.match(/<img [^>]*src=["']([^"']+)["']/i);
        const nameMatch = cosBlock.match(/<p>(.*?)<\/p>/s);

        let img = imgMatch ? imgMatch[1].trim() : undefined;
        if (img && !img.startsWith("http")) img = "https://sotdb.gg" + img;

        const name = nameMatch ? nameMatch[1].replace(/<[^>]+>/g, "").trim() : "Unlocked Cosmetic";

        let type = "Cosmetic";

        cosmetics.push({ name, image: img, type, link: `https://sotdb.gg${match[1]}` });
      }

      const cleanTitle = canonicalKey(title);
      if (cleanTitle.includes(normalizedKey) || normalizedKey.includes(cleanTitle)) {
        foundCosmetics = cosmetics;

        const descMatch = cardHtml.match(/<div class="card-body">[\s\S]*?<p><em>(.*?)<\/em><\/p>/s);
        if (descMatch) {
          foundDescription = descMatch[1].replace(/<[^>]+>/g, "").trim();
        }

        const gradeRegex = /<span class="grade-text">[\s\S]*?<strong>(Grade \d+:?)<\/strong>[\s\S]*?(\d+[^<]*)/gi;
        let gMatch;
        while ((gMatch = gradeRegex.exec(cardHtml)) !== null) {
          foundGrades.push({
            name: gMatch[1].replace(":", "").trim(),
            requirement: gMatch[2].trim()
          });
        }
        if (cosmetics.length > 0) break;
      }
    }

    const result = {
      query,
      sotdbUrl: searchUrl,
      description: foundDescription,
      rewardItems: foundCosmetics,
      grades: foundGrades,
      fetchedAt: new Date().toISOString()
    };

    sotdbRewardsCache.set(normalizedKey, result);
    saveSotdbRewardsCache();
    return result;
  } catch (err: any) {
    console.error(`Error scraping SoTDB rewards for "${query}":`, err.message);
    return {
      query,
      sotdbUrl: searchUrl,
      rewardItems: [],
      error: err.message
    };
  }
}

export function mapSotImportedData(rawImportData: any): typeof MOCK_SOT_DATA {
  const mapped = JSON.parse(JSON.stringify(MOCK_SOT_DATA));
  mapped.achievements = [];

  if (!rawImportData) return mapped;

  const importData = { ...rawImportData };
  for (const key in importData) {
    if (importData[key] && typeof importData[key] === 'object' && 'data' in importData[key]) {
      importData[key] = importData[key].data;
    }
  }

  if (importData.avatarUrl) {
    mapped.avatarUrl = importData.avatarUrl;
  }

  const gamertag = importData.gamertag || importData.overview?.gamertag || importData.overview?.player?.gamertag || importData.overview?.pirateName;
  if (gamertag) {
    mapped.pirateName = gamertag;
  }

  let titleRaw = "";
  if (importData.balance?.title) {
    titleRaw = importData.balance.title;
  } else if (importData.overview?.balance?.title) {
    titleRaw = importData.overview.balance.title;
  } else if (importData.overview?.title) {
    titleRaw = importData.overview.title;
  } else if (importData.overview?.player?.title) {
    titleRaw = importData.overview.player.title;
  } else if (importData.player?.title) {
    titleRaw = importData.player.title;
  } else if (importData.title) {
    titleRaw = importData.title;
  } else if (importData.reputation?.title) {
    titleRaw = importData.reputation.title;
  } else if (importData.overview?.pirateTitle) {
    titleRaw = importData.overview.pirateTitle;
  }

  if (titleRaw) {
    if (typeof titleRaw === "object") {
      const resolvedTitle = (titleRaw as any).LocalisedTitle || (titleRaw as any).name || (titleRaw as any).title || (titleRaw as any).Title || (titleRaw as any).Name || "";
      if (resolvedTitle) {
        mapped.pirateTitle = resolvedTitle;
      }
    } else {
      mapped.pirateTitle = titleRaw;
    }
  }

  const b = importData.balance || importData.overview?.balance;
  if (b) {
    const parseNum = (v: any) => parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 0;
    if (Array.isArray(b)) {
      b.forEach((item: any) => {
        const name = String(item.currency || item.Currency || item.name || item.Name || "").toLowerCase();
        const val = item.amount || item.balance || item.value || item.Amount || item.Balance || item.Value || 0;
        if (name.includes("gold")) mapped.stats.gold = parseNum(val);
        if (name.includes("doubloon")) mapped.stats.doubloons = parseNum(val);
        if (name.includes("ancient")) mapped.stats.ancientCoins = parseNum(val);
      });
    } else {
      mapped.stats.gold = b.gold !== undefined ? parseNum(b.gold) : (b.Gold !== undefined ? parseNum(b.Gold) : mapped.stats.gold);
      mapped.stats.doubloons = b.doubloons !== undefined ? parseNum(b.doubloons) : (b.Doubloons !== undefined ? parseNum(b.Doubloons) : mapped.stats.doubloons);
      mapped.stats.ancientCoins = b.ancientCoins !== undefined ? parseNum(b.ancientCoins) : (b.AncientCoins !== undefined ? parseNum(b.AncientCoins) : (b.ancientcoins !== undefined ? parseNum(b.ancientcoins) : mapped.stats.ancientCoins));
    }
  }

  let treasureSold = 0;
  let provisionsEaten = 0;
  let repairsMade = 0;
  let trapsDisarmed = 0;
  let skeletonsKilled = 0;
  let enemyMimicked = 0;

  function scanStats(node: any) {
    if (!node || typeof node !== "object") return;

    if (typeof node.LocalisedTitle === "string" && node.Value !== undefined) {
      const title = node.LocalisedTitle.toLowerCase();
      const val = parseInt(String(node.Value).replace(/[^0-9]/g, ""), 10);
      if (!isNaN(val)) {
        if (title.includes("treasures sold") || title.includes("treasure sold")) {
          treasureSold = Math.max(treasureSold, val);
        }
        if (title.includes("provisions eaten") || title.includes("food eaten") || title.includes("provisions consumed")) {
          provisionsEaten = Math.max(provisionsEaten, val);
        }
        if (title.includes("repairs made")) {
          repairsMade = Math.max(repairsMade, val);
        }
        if (title.includes("traps disarmed") || title.includes("enemy traps disarmed")) {
          trapsDisarmed = Math.max(trapsDisarmed, val);
        }
        if (title.includes("skeletons vanquished") || title.includes("skeletons defeated") || title.includes("skeletons killed")) {
          skeletonsKilled = Math.max(skeletonsKilled, val);
        }
        if (title.includes("enemies mimicked") || title.includes("enemy mimicked")) {
          enemyMimicked = Math.max(enemyMimicked, val);
        }
      }
    }

    for (const key of Object.keys(node)) {
      const lk = key.toLowerCase();
      const val = parseInt(String(node[key]).replace(/[^0-9]/g, ""), 10);
      if (!isNaN(val)) {
        if (lk === "treasuresold" || lk === "treasures_sold" || lk === "treasure_sold") {
          treasureSold = Math.max(treasureSold, val);
        }
        if (lk === "provisionseaten" || lk === "provisions_eaten" || lk === "food_eaten" || lk === "provisionsconsumed") {
          provisionsEaten = Math.max(provisionsEaten, val);
        }
        if (lk === "repairsmade" || lk === "repairs_made") {
          repairsMade = Math.max(repairsMade, val);
        }
        if (lk === "trapsdisarmed" || lk === "traps_disarmed" || lk === "enemytrapsdisarmed") {
          trapsDisarmed = Math.max(trapsDisarmed, val);
        }
        if (lk === "skeletonsdefeated" || lk === "skeletons_defeated" || lk === "skeletonskilled" || lk === "skeletons_killed") {
          skeletonsKilled = Math.max(skeletonsKilled, val);
        }
        if (lk === "enemiesmimicked" || lk === "enemies_mimicked" || lk === "enemymimicked" || lk === "enemy_mimicked") {
          enemyMimicked = Math.max(enemyMimicked, val);
        }
      }

      if (typeof node[key] === "object" && node[key] !== null) {
        scanStats(node[key]);
      }
    }
  }

  scanStats(importData);

  if (treasureSold > 0) mapped.stats.treasureSold = treasureSold;
  if (provisionsEaten > 0) mapped.stats.provisionsEaten = provisionsEaten;
  if (repairsMade > 0) mapped.stats.repairsMade = repairsMade;
  if (trapsDisarmed > 0) mapped.stats.trapsDisarmed = trapsDisarmed;
  if (skeletonsKilled > 0) mapped.stats.skeletonsKilled = skeletonsKilled;
  if (enemyMimicked > 0) mapped.stats.enemyMimicked = enemyMimicked;

  const repSource = importData.reputation?.factions || importData.reputation;
  if (repSource) {
    const rawFactions = Array.isArray(repSource) 
      ? repSource 
      : Object.entries(repSource).map(([key, val]: [string, any]) => ({ id: key, ...val }));
      
    mapped.factions = mapped.factions.map((fac: any) => {
      const match = rawFactions.find((rf: any) => {
        if (!rf) return false;
        const rfId = String(rf.id || rf.name || "").toLowerCase().replace(/[\s_]/g, "");
        const facId = String(fac.id || "").toLowerCase().replace(/[\s_]/g, "");
        
        if (fac.id === "guardians_of_fortune" && (rfId === "piratelord" || rfId.includes("guardian"))) {
          return true;
        }
        if (fac.id === "servants_of_the_flame" && (rfId === "flameheart" || rfId.includes("servant"))) {
          return true;
        }
        
        return rfId.includes(facId) || facId.includes(rfId) ||
               String(rf.name || "").toLowerCase() === String(fac.name || "").toLowerCase();
      });

      if (match) {
        const level = match.Level ?? match.level ?? match.currentLevel ?? fac.level;
        const progressVal = match.Progress ?? match.progress ?? match.xp ?? match.currentXp;
        const xp = (progressVal !== undefined && progressVal <= 1 && progressVal >= 0) ? Math.round(progressVal * 100) : (progressVal ?? fac.xp);
        const distinction = match.DistinctionLevel ?? match.distinctionLevel ?? match.Distinction ?? match.distinction ?? 0;
        
        let maxLevel = fac.maxLevel || 100;
        if (fac.id === "hunters_call") {
          maxLevel = distinction > 0 ? 100 : 50;
        } else if (fac.id === "guardians_of_fortune" || fac.id === "servants_of_the_flame") {
          maxLevel = 100;
        } else {

          if (distinction > 0) {
            maxLevel = 100;
          } else {
            if (fac.id === "athenas_fortune") {
              maxLevel = level > 30 ? 100 : 30;
            } else {
              maxLevel = level > 75 ? 100 : 75;
            }
          }
        }

        return {
          ...fac,
          level: level,
          xp: xp,
          rank: match.Rank ?? match.rank ?? match.rankName ?? fac.rank,
          motto: match.Motto ?? match.motto ?? fac.motto,
          distinction: distinction,
          maxLevel: maxLevel
        };
      }
      return fac;
    });
  }

  function formatAchievementDescription(desc: string): string {
    if (!desc) return "";
    let clean = desc.trim();

    const prefixRegex = /^received\s+(?:the|a)\s+commendation\s+(?:for|of)\s+/i;
    if (prefixRegex.test(clean)) {
      clean = clean.replace(prefixRegex, "");
      clean = clean.charAt(0).toUpperCase() + clean.slice(1);
    }

    const completedRegex = /^you\s+completed\s+the\s+['""].*?['""]\s+commendation\.?/i;
    const earnedRegex = /^you\s+earned\s+the\s+commendation\s+['""].*?['""]\.?/i;
    if (completedRegex.test(clean) || earnedRegex.test(clean)) {

    }

    if (/^you\s+/i.test(clean)) {
      clean = clean.replace(/^you\s+/i, "");
      clean = clean.charAt(0).toUpperCase() + clean.slice(1);
    } else if (/^as\s+an\s+emissary,\s+you\s+/i.test(clean)) {
      clean = "As an Emissary, " + clean.replace(/^as\s+an\s+emissary,\s+you\s+/i, "");
    } else if (/^as\s+emissaries,\s+you\s+/i.test(clean)) {
      clean = "As Emissaries, " + clean.replace(/^as\s+emissaries,\s+you\s+/i, "");
    }

    const words = clean.split(/\s+/);
    if (words.length > 0) {
      const firstWordLower = words[0].toLowerCase();
      const verbMap: Record<string, string> = {
        "used": "Use",
        "defeated": "Defeat",
        "sold": "Sell",
        "completed": "Complete",
        "completing": "Complete",
        "dived": "Dive",
        "travelled": "Travel",
        "traveled": "Travel",
        "killed": "Kill",
        "hit": "Hit",
        "attempted": "Attempt",
        "found": "Find",
        "earned": "Earn",
        "earning": "Earn",
        "sailed": "Sail",
        "sailing": "Sail",
        "reached": "Reach",
        "unlocked": "Unlock",
        "become": "Become",
        "bought": "Buy",
        "delivered": "Deliver",
        "delivering": "Deliver",
        "discovered": "Discover",
        "discovering": "Discover",
        "captured": "Capture",
        "capturing": "Capture",
        "handed": "Hand",
        "purchased": "Purchase",
        "spent": "Spend",
        "vomited": "Vomit",
        "fired": "Fire",
        "played": "Play",
        "voted": "Vote",
        "met": "Meet",
        "gained": "Gain"
      };

      if (verbMap[firstWordLower]) {
        words[0] = verbMap[firstWordLower];
        clean = words.join(" ");
      }
    }

    return clean;
  }

  const allFoundCommendations: any[] = [];
  function collectCommendations(node: any, parentKey: string = "") {
    if (!node || typeof node !== "object") return;
    
    const pk = parentKey.toLowerCase().replace(/[^a-z]/g, "");
    if (pk.includes("milestone") || 
        pk === "thegoldseeker" || 
        pk === "thevoyager" || 
        pk === "theemissary" || 
        pk === "thehunter" || 
        pk === "thefeared" || 
        pk === "therogue" || 
        pk === "theillfated" || 
        pk === "thecaptain" || pk === "theguild" || pk === "guildmilestones" ||
        pk === "shipmilestones" ||
        pk === "piratemilestones"
    ) return;
    
    const displayName = node.DisplayName ?? node.displayName ?? node.LocalisedTitle ?? node.localisedTitle;
    const threshold = node.Threshold ?? node.threshold ?? node.Target ?? node.target ?? node.ThresholdValue ?? node.thresholdValue;
    const value = node.Value ?? node.value ?? node.CurrentProgress ?? node.currentProgress ?? node.Progress ?? node.progress;
    
    const isEmblem = typeof displayName === "string" && threshold !== undefined;
    const isXboxAch = (typeof node.Name === "string" || typeof node.name === "string") && (node.Progress !== undefined || node.progress !== undefined);

    let cleanFaction = parentKey || "";
    if (
      cleanFaction.toLowerCase() === "sorted" ||
      cleanFaction.toLowerCase() === "achievements" ||
      cleanFaction.toLowerCase() === "reputation" ||
      cleanFaction === ""
    ) {
      cleanFaction = "General";
    } else {
      if (cleanFaction === "ReapersBones") cleanFaction = "Reapers Bones";
      if (cleanFaction === "GoldHoarders") cleanFaction = "Gold Hoarders";
      if (cleanFaction === "MerchantAlliance") cleanFaction = "Merchant Alliance";
      if (cleanFaction === "OrderOfSouls") cleanFaction = "Order of Souls";
      if (cleanFaction === "AthenasFortune") cleanFaction = "Athenas Fortune";
      if (cleanFaction === "HuntersCall") cleanFaction = "Hunters Call";
      if (cleanFaction.toLowerCase() === "bilgerats") cleanFaction = "Adventures at Sea";
      if (cleanFaction.toLowerCase() === "flameheart") cleanFaction = "Servants of the Flame";
      if (cleanFaction.toLowerCase() === "piratelord") cleanFaction = "Guardians of Fortune";
    }

    if (isEmblem) {
      if (typeof displayName === "string") {
        if (displayName.includes("Merchant Forager") || displayName.includes("Black Powder Merchant")) {
          cleanFaction = "Merchant Alliance";
        } else if (displayName.includes("Veil Seeker")) {
          cleanFaction = "Athenas Fortune";
        } else if (displayName.includes("Blessing of Athena's Fortune")) {
          cleanFaction = "Guardians of Fortune";
        } else if (displayName.includes("Ritual of the Flame")) {
          cleanFaction = "Servants of the Flame";
        }
      }

      const p = parseFloat(String(value ?? 0));
      const t = parseFloat(String(threshold ?? 100));
      let finalProgress = isNaN(p) ? 0 : p;
      let finalMaxProgress = isNaN(t) ? 100 : t;
      
      const isExplicitlyCompleted = node.Completed ?? node.completed ?? node.HasCompleted ?? node.hasCompleted ?? node.State === "Completed" ?? node.state === "Completed";
      
      if (finalMaxProgress === 0) {
        if (isExplicitlyCompleted || finalProgress > 0) {
            finalMaxProgress = Math.max(1, finalProgress);
        } else {
            finalMaxProgress = 1;
        }
      }
      
      if (finalMaxProgress === 1 && isExplicitlyCompleted) {
          finalProgress = 1;
      }
      
      const isCompleted = isExplicitlyCompleted || (finalProgress >= finalMaxProgress && finalMaxProgress > 0);
      
      const normKey = canonicalKey(displayName);
      const cached = sotdbRewardsCache.get(normKey);
      allFoundCommendations.push({
        id: node.id || normKey || String(Date.now() + Math.random()),
        name: displayName,
        description: formatAchievementDescription(node.Description ?? node.description ?? ""),
        progress: finalProgress,
        maxProgress: finalMaxProgress,
        completed: isCompleted,
        faction: cleanFaction,
        isCommendation: true,
        image: node.Image ?? node.image ?? "",
        grades: cached?.grades || [],
        rewardItems: cached?.rewardItems || [],
        subCategory: cached?.subCategory || undefined
      });
    } else if (isXboxAch) {
      const name = node.Name ?? node.name;
      const desc = formatAchievementDescription(node.Description ?? node.description ?? "");
      const progressPercent = parseFloat(String(node.Progress ?? node.progress ?? 0));

      const parseTargetCount = (titleText: string, descText: string): number => {
        const fullText = (titleText + " " + descText).toLowerCase();
        
        if (fullText.includes("three trading companies") || fullText.includes("three companies")) return 3;
        if (fullText.includes("five times") || fullText.includes("five players") || fullText.includes("5 times")) return 5;
        if (fullText.includes("ten times") || fullText.includes("10 times")) return 10;
        
        const cleanedDesc = descText.replace(/,/g, "");
        const matches = cleanedDesc.match(/\b\d+\b/g);
        if (matches) {

          for (const m of matches) {
            const num = parseInt(m, 10);
            if (num === 1000 || num === 500 || num === 250 || num === 100 || num === 50 || num === 25 || num === 10 || num === 5 || num === 3 || num === 2) {
              return num;
            }
          }

          for (const m of matches) {
            const num = parseInt(m, 10);
            if (num > 1 && num < 5000) return num;
          }
        }
        return 1;
      };

      const maxProgress = parseTargetCount(name, desc);
      let progress = parseFloat(((progressPercent / 100) * maxProgress).toFixed(1));
      
      if (progressPercent >= 100) {
        progress = maxProgress;
      }

      allFoundCommendations.push({
        id: node.id || name.toLowerCase().replace(/[^a-z0-9]/g, "_") || String(Date.now() + Math.random()),
        name: name,
        description: desc,
        progress: isNaN(progress) ? 0 : progress,
        maxProgress: isNaN(maxProgress) ? 1 : maxProgress,
        completed: progressPercent >= 100 || progress >= maxProgress,
        faction: cleanFaction,
        isCommendation: false,
        image: node.MediaUrl ?? node.mediaUrl ?? node.Media ?? node.media ?? ""
      });
    }
    
    for (const key of Object.keys(node)) {
      const kk = key.toLowerCase().replace(/[^a-z]/g, "");
      if (kk.includes("milestone") || 
          kk === "thegoldseeker" || 
          kk === "thevoyager" || 
          kk === "theemissary" || 
          kk === "thehunter" || 
          kk === "thefeared" || 
          kk === "therogue" || 
          kk === "theillfated" || 
          kk === "thecaptain" || kk === "theguild" || kk === "guildmilestones"
      ) continue;
      
      if (typeof node[key] === "object" && node[key] !== null) {
        let nextParent = parentKey;
        if (key.toLowerCase() === "factions" || key.toLowerCase() === "reputation" || key.toLowerCase() === "achievements") {
          nextParent = key;
        } else if (parentKey === "factions" || parentKey === "reputation" || parentKey === "achievements") {
          nextParent = node[key].name || node[key].id || key;
        }
        collectCommendations(node[key], nextParent);
      }
    }
  }
  
  collectCommendations(importData);

  const nameToCommMap = new Map<string, any>();
  for (const c of allFoundCommendations) {
    const key = c.name.toLowerCase().trim();
    if (!nameToCommMap.has(key)) {
      nameToCommMap.set(key, c);
    } else {
      const existing = nameToCommMap.get(key);
      if (c.completed && !existing.completed) {
        nameToCommMap.set(key, c);
      } else if (c.progress > existing.progress) {
        nameToCommMap.set(key, c);
      }
    }
  }
  const dedupedCommendations = Array.from(nameToCommMap.values());

  mapped.achievements = mapped.achievements.map((ach: any) => {
    const synonyms: { [key: string]: string[] } = {
      "keeper of glittering hoards": ["hoarder of the captain's gold", "hoarder of the captain’s gold", "keeper of a glittering hoard"],
      "plunderer of flags": ["reaper's bones disciplined", "reaper's bones reaped", "reaper’s bones disciplined"],
      "\"sailor of the shores of gold\" title": ["sailor of the shores of gold"]
    };

    const searchNames = [
      ach.name.toLowerCase().replace(/[^a-z0-9]/g, ""),
      ...(synonyms[ach.name.toLowerCase().trim()] || []).map(s => s.toLowerCase().replace(/[^a-z0-9]/g, ""))
    ];

    const match = dedupedCommendations.find((c: any) => {
      const cName = c.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      return searchNames.includes(cName);
    });
    
    if (match) {
      return {
        ...ach,
        description: match.description || ach.description,
        progress: match.progress,
        maxProgress: match.maxProgress,
        completed: match.completed,
        isCommendation: match.isCommendation ?? ach.isCommendation,
        image: match.image || ach.image,
        faction: match.faction || ach.faction
      };
    }
    return ach;
  });

  const currentNames = new Set(mapped.achievements.map((a: any) => a.name.toLowerCase()));
  const currentIds = new Set(mapped.achievements.map((a: any) => a.id));

  const milestoneNameBlacklist = [
    "provisions eaten", "provisions cooked", "nautical miles sailed", "times sunk", 
    "skeletons defeated", "gold earned", "doubloons earned", "days at sea", 
    "islands visited", "voyages completed", "treasures sold", "treasure sold",
    "quests completed", "sea forts conquered", "ghost ships defeated",
    "phantoms defeated", "shanties played", "grogs poured", "minutes spent sleeping",
    "minutes spent sitting", "damage repaired", "minutes spent in storms", "minutes spent in fires",
    "fish caught", "megalodons defeated", "krakens defeated", "skeleton ships defeated",
    "rowboats moored", "sirens defeated", "ocean crawlers defeated", "shark meat cooked",
    "kraken meat cooked", "megalodon meat cooked", "pork cooked", "chicken cooked",
    "snake cooked", "bounties completed", "cargo runs completed", "captains defeated",
    "tall tales completed", "cannons fired", "emissary value earned", "gold earned as an emissary"
  ];

  for (const c of dedupedCommendations) {
    if (isSotdbMilestone(c.name, c.id, c.faction)) {
      continue;
    }

    const cf = (c.faction || "").toLowerCase();
    const cn = c.name.toLowerCase().trim();
    if (cf === "general" || cf === "" || cf === "ship_milestones" || cf === "pirate_milestones" || cf === "guild_milestones") {
      if (milestoneNameBlacklist.includes(cn) || 
          cn.startsWith("minutes spent ") || 
          cn.startsWith("times sunk") || 
          cn.startsWith("nautical miles ") ||
          cn.startsWith("ships sunk") ||
          cn.startsWith("skeletons defeated") ||
          cn.includes("provisions") ||
          cn.includes("days at sea") ||
          cn.includes("islands visited")) {
        continue;
      }
    }
    if (!currentNames.has(c.name.toLowerCase())) {
      let uniqueId = c.id;
      if (currentIds.has(uniqueId)) {
        uniqueId = `${uniqueId}_${Math.random().toString(36).substr(2, 5)}`;
      }
      
      const normKey2 = canonicalKey(c.name);

      let matchSource = null;
      let advCacheMatch = adventuresAtSeaCache.find((a: any) => canonicalKey(a.name) === normKey2);
      let ttCacheMatch = tallTalesCache.find((a: any) => canonicalKey(a.name) === normKey2);
      
      if (advCacheMatch) {
         matchSource = advCacheMatch;
      } else if (ttCacheMatch) {
         matchSource = ttCacheMatch;
      }
      
      mapped.achievements.push({
        id: uniqueId,
        name: matchSource?.name || c.name,
        description: matchSource?.description || c.description,
        progress: c.progress,
        maxProgress: matchSource?.maxProgress || c.maxProgress,
        completed: c.completed,
        faction: matchSource?.faction || advCacheMatch?.faction || c.faction,
        isCommendation: matchSource?.isCommendation ?? c.isCommendation,
        image: matchSource?.image || advCacheMatch?.image || c.image,
        grades: c.grades || matchSource?.grades || advCacheMatch?.grades || [],
        rewardItems: c.rewardItems || matchSource?.rewardItems || advCacheMatch?.rewardItems || [],
        subCategory: matchSource ? matchSource.subCategory : undefined,
        tallTaleGroup: matchSource ? matchSource.tallTaleGroup : undefined
      });
      currentNames.add(c.name.toLowerCase());
      currentIds.add(uniqueId);
    }
  }

  for (const c of creatorCrewCache) {
    const uniqueId = c.id || canonicalKey(c.name);
    if (!currentIds.has(uniqueId) && !currentNames.has(c.name.toLowerCase())) {
      mapped.achievements.push({
        id: uniqueId,
        name: c.name,
        description: c.description,
        progress: c.progress,
        maxProgress: c.maxProgress,
        completed: c.completed,
        faction: c.faction,
        isCommendation: c.isCommendation,
        image: c.image,
        grades: c.grades || [],
        rewardItems: c.rewardItems || []
      });
      currentNames.add(c.name.toLowerCase());
      currentIds.add(uniqueId);
    }
  }

  const finalAchievements: any[] = [];
  const finalSeenNames = new Set<string>();
  const finalSeenIds = new Set<string>();
  
  mapped.achievements = mapped.achievements.filter((a: any) => {
    if (a.description && a.description.toLowerCase().includes("automatically discovered commendation")) return false;
    if (a.name && a.name.endsWith(" Commendation")) return false;
    return true;
  });

  
  for (const adv of adventuresAtSeaCache) {
    if (!currentNames.has(adv.name.toLowerCase())) {
      mapped.achievements.push(adv);
      currentNames.add(adv.name.toLowerCase());
      currentIds.add(adv.id);
    }
  }
  for (const tt of tallTalesCache) {
    if (!currentNames.has(tt.name.toLowerCase())) {
      mapped.achievements.push(tt);
      currentNames.add(tt.name.toLowerCase());
      currentIds.add(tt.id);
    }
  }


  for (const ach of mapped.achievements) {
    const nameKey = ach.name.toLowerCase().trim();
    let idKey = ach.id;

    if (finalSeenNames.has(nameKey)) {
      continue;
    }

    if (finalSeenIds.has(idKey)) {
      idKey = `${idKey}_${Math.random().toString(36).substr(2, 5)}`;
    }

    finalAchievements.push({
      ...ach,
      id: idKey
    });

    finalSeenNames.add(nameKey);
    finalSeenIds.add(idKey);
  }

  mapped.achievements = finalAchievements.filter((a: any) => {
    const n = (a.name || "").toLowerCase();
    if (n.includes("sailor of the shores of gold")) {
      return false;
    }
    return true;
  });

  mapped.achievements.forEach((ach: any) => {
    if (ach.name) {
      if (ach.name.includes("Merchant Forager") || ach.name.includes("Black Powder Merchant") || ach.name.includes("Get Wrecked")) {
        ach.faction = "Merchant Alliance";
      } else if (ach.name.includes("Veil Seeker")) {
        ach.faction = "Athenas Fortune";
      } else if (ach.name.includes("Blessing of Athena's Fortune")) {
        ach.faction = "Guardians of Fortune";
      } else if (ach.name.includes("Ritual of the Flame")) {
        ach.faction = "Servants of the Flame";
      }
    }

    if (!ach.completed && ach.description && ach.description.includes("Earn the '")) {
      const match = ach.description.match(/Earn the '([^']+)' commendation/i);
      if (match) {
        const targetName = match[1].toLowerCase().trim();
        const targetAch = mapped.achievements.find((a: any) => (a.name || "").toLowerCase().trim() === targetName);
        if (targetAch && targetAch.completed) {
          ach.completed = true;
          ach.progress = ach.maxProgress || 1;
        } else if (targetAch && typeof targetAch.progress === "number") {
           ach.progress = targetAch.progress;
           ach.maxProgress = targetAch.maxProgress || ach.maxProgress;
           if (ach.progress >= ach.maxProgress) ach.completed = true;
        }
      }
    }
  });

  return mapped;
}

const SOTDB_ALL_GRADES_FILE = path.join(GAME_DATA_DIR, "sotdb", "all-grades.json");
async function syncAllCommendationGradesFromSotdb(forceRefresh = false) {
  if (fs.existsSync(SOTDB_ALL_GRADES_FILE) && !forceRefresh) {
    try {
      const stats = fs.statSync(SOTDB_ALL_GRADES_FILE);
      if (Date.now() - stats.mtimeMs < 7 * 86400000) {
        console.log(`\x1b[33m[SoTDB]\x1b[0m Using cached all commendation grades (age: ${Math.round((Date.now() - stats.mtimeMs) / 86400000)} days).`);
        return;
      }
    } catch(e) {}
  }
  console.log(`\x1b[33m[SoTDB]\x1b[0m Scraping all commendations to cache grades on startup...`);
  try {
    const res = await fetch("https://sotdb.gg/");
    if (!res.ok) return;
    const html = await res.text();
    const catRegex = /href="(\/category\/[^"]+)"/g;
    let match;
    const catsToVisit = new Set<string>();
    
    while ((match = catRegex.exec(html)) !== null) {
      if (!match[1].includes("milestone") && !match[1].includes("tall-tales")) {
        catsToVisit.add(match[1]);
      }
    }

    const visited = new Set<string>();
    
    for (const catUrl of catsToVisit) {
      if (visited.has(catUrl)) continue;
      visited.add(catUrl);
      
      try {
        const catRes = await fetch("https://sotdb.gg" + catUrl);
        if (!catRes.ok) continue;
        const catHtml = await catRes.text();

        let subMatch;
        const pageRegex = /href="(\/category\/[^"]+)"/g;
        while ((subMatch = pageRegex.exec(catHtml)) !== null) {
          if (!subMatch[1].includes("milestone") && !subMatch[1].includes("tall-tales") && !visited.has(subMatch[1]) && !catsToVisit.has(subMatch[1])) {
            catsToVisit.add(subMatch[1]);
          }
        }

        const cards = catHtml.split('<div class="commendation-card card"');
        let count = 0;
        for (let i = 1; i < cards.length; i++) {
          const cardHtml = cards[i];
          const titleMatch = cardHtml.match(/<h2[^>]*>(.*?)<\/h2>/s);
          if (!titleMatch) continue;

          let name = titleMatch[1].replace(/<[^>]+>/g, "").trim();
          const normalizedKey = canonicalKey(name);
          
          let foundGrades: any[] = [];
          const gradeRegex = /<span class="grade-text">[\s\S]*?<strong>(Grade \d+:?)<\/strong>[\s\S]*?(\d+[^<]*)/gi;
          let gMatch;
          while ((gMatch = gradeRegex.exec(cardHtml)) !== null) {
            foundGrades.push({
              name: gMatch[1].replace(":", "").trim(),
              requirement: gMatch[2].trim()
            });
          }

          const cosRegex = /<a href=["'](\/cosmetic\/\d+\/?)["'] class=["']cosmetic-item["'][\s\S]*?<\/a>/gi;
          let matchCos;
          const cosmetics: any[] = [];
          while ((matchCos = cosRegex.exec(cardHtml)) !== null) {
            const cosBlock = matchCos[0];
            const imgMatch = cosBlock.match(/<img [^>]*src=["']([^"']+)["']/i);
            const nameMatch = cosBlock.match(/<p>(.*?)<\/p>/s);
            let img = imgMatch ? imgMatch[1].trim() : undefined;
            if (img && !img.startsWith("http")) img = "https://sotdb.gg" + img;
            const cosName = nameMatch ? nameMatch[1].replace(/<[^>]+>/g, "").trim() : "Unlocked Cosmetic";
            let type = "Cosmetic";
            const nLow = cosName.toLowerCase();
            if (nLow.includes("title")) type = "Title";
            else if (nLow.includes("gloves") || nLow.includes("hat") || nLow.includes("jacket") || nLow.includes("boots") || nLow.includes("pegleg") || nLow.includes("eyepatch") || nLow.includes("hook") || nLow.includes("shirt") || nLow.includes("trousers") || nLow.includes("belt") || nLow.includes("dress") || nLow.includes("beard") || nLow.includes("hair") || nLow.includes("makeup") || nLow.includes("tattoo") || nLow.includes("scar") || nLow.includes("curse")) type = "Clothing & Vanity";
            else if (nLow.includes("cutlass") || nLow.includes("rapier") || nLow.includes("heavy sword") || (nLow.includes("sword") && !nLow.includes("sword of souls"))) type = "Sword";
            else if (nLow.includes("blade") && !nLow.includes("midnight blades") && !nLow.includes("blades")) type = "Sword";
            else if (nLow.includes("pistol") || nLow.includes("blunderbuss") || nLow.includes("eye of reach")) type = "Weapon";
            else if (nLow.includes("bucket") || nLow.includes("lantern") || nLow.includes("compass") || nLow.includes("spyglass") || nLow.includes("shovel") || nLow.includes("tankard") || nLow.includes("speaking trumpet") || nLow.includes("pocket watch") || nLow.includes("rod") || nLow.includes("fishing")) type = "Equipment";
            else if (nLow.includes("hurdy-gurdy") || nLow.includes("drum") || nLow.includes("banjo") || nLow.includes("concertina")) type = "Instrument";
            else if (nLow.includes("sail") || nLow.includes("hull") || nLow.includes("wheel") || nLow.includes("figurehead") || nLow.includes("capstan") || nLow.includes("cannon") || nLow.includes("flag")) type = "Ship Customization";
            else if (nLow.includes("emote")) type = "Emote";
            cosmetics.push({ name: cosName, image: img, type, link: `https://sotdb.gg${matchCos[1]}` });
          }

          const urlParts = catUrl.split("/");
          let subCategory = "";
          if (urlParts.length >= 4 && urlParts[3] === "adventures-at-sea" && urlParts[4]) {
             subCategory = urlParts[4].replace(/-/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase());
          }

          const existing = sotdbRewardsCache.get(normalizedKey) || {};
          const updates: any = { fetchedAt: new Date().toISOString() };
          
          if (foundGrades.length > 0) {
             updates.grades = foundGrades;
             if (foundGrades.length >= 2) count++;
          }
          if (subCategory) {
             updates.subCategory = subCategory;
          }
          if (cosmetics.length > 0) {
             updates.rewardItems = cosmetics;
          }
          
          if (Object.keys(updates).length > 1) {
             sotdbRewardsCache.set(normalizedKey, { ...existing, ...updates });
          }
        }
        console.log(`\x1b[33m[SoTDB]\x1b[0m Synced ${count} multi-grade commendations from ${catUrl}`);
      } catch (err) {
        console.error(`Error scraping ${catUrl}:`, err);
      }
    }
    saveSotdbRewardsCache();
    console.log(`\x1b[33m[SoTDB]\x1b[0m Finished scraping all multi-grade commendations.`);
    
    let pirateName = "Pirate";
    try {
      if (fs.existsSync(PIRATE_PROFILE_FILE)) {
        const raw = JSON.parse(fs.readFileSync(PIRATE_PROFILE_FILE, "utf-8"));
        if (raw.gamertag) {
           pirateName = raw.gamertag;
        }
      }
    } catch(e) {}
    
    const luckMessages = [
      `Good luck, ${pirateName}! May the Reaper's Mark never find yer sails.`,
      `Good luck, ${pirateName}! May yer hold be filled with Chests of Wondrous Secrets!`,
      `Good luck, ${pirateName}! Keep yer cannons loaded and yer eye on the horizon.`,
      `Good luck, ${pirateName}! May the Ferryman hold off on yer claim today.`,
      `Good luck, ${pirateName}! The Ferry of the Damned can wait—go fetch that plunder!`,
      `Good luck, ${pirateName}! Sail true, hit yer shots, and leave no booty behind.`,
      `Good luck, ${pirateName}! May the winds speed ye toward Pirate Legend status!`,
      `Good luck, ${pirateName}! Watch the depths—the Megalodon hungers!`,
      `Good luck, ${pirateName}! May the Athena's Fortune shine upon yer voyage.`,
      `Good luck, ${pirateName}! We sail together through wind, wave, and flame!`
    ];
    
    fs.writeFileSync(SOTDB_ALL_GRADES_FILE, JSON.stringify({ done: true }), "utf8");
    console.log(`\x1b[94m[SoT Companion]\x1b[0m ${luckMessages[Math.floor(Math.random() * luckMessages.length)]}`);
  } catch (err) {
    console.error("Error in syncAllCommendationGradesFromSotdb:", err);
  }
}
async function startServer() {
  const app = express();

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (origin.includes("seaofthieves.com") || origin.includes("localhost") || origin.includes("run.app"))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Allow-Credentials", "true");
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });

  app.use(express.json({ limit: "25mb" }));

  const MEDIA_DIR = path.join(SYSTEM_DIR, "attachments");
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, MEDIA_DIR);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      const customName = req.body.customName || req.query.customName;
      if (customName) {
        cb(null, customName + ext);
      } else {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
      }
    }
  });
  const upload = multer({ storage: storage });
  app.use('/media', express.static(MEDIA_DIR));

  app.delete("/api/media/:filename", (req, res) => {
    const filename = req.params.filename;
    const filepath = path.join(MEDIA_DIR, filename);
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'File not found' });
    }
  });

  app.post("/api/upload-media", upload.single('file'), (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const mediaUrl = `/media/${req.file.filename}`;
    res.json({ url: mediaUrl, type: req.file.mimetype.startsWith('video/') ? 'video' : 'image' });
  });

  app.get("/api/load", (req, res) => {
    try {
      let hasProfile = false;
      if (fs.existsSync(PIRATE_PROFILE_FILE)) {
        const stats = fs.statSync(PIRATE_PROFILE_FILE);
        if (stats.size > 0) {
          hasProfile = true;
        }
      }
      if (fs.existsSync(USER_DATA_FILE) && fs.statSync(USER_DATA_FILE).size > 0) {
        const fileContent = fs.readFileSync(USER_DATA_FILE, "utf8");
        const state = JSON.parse(fileContent);
        if (state.pinnedAchievements) {
          state.pinnedAchievements = state.pinnedAchievements.filter((a: any) => {
          if (a.description && a.description.toLowerCase().includes("automatically discovered commendation")) return false;
          if (a.name && a.name.endsWith(" Commendation")) return false;
          if (a.faction === "Adventures at Sea") return false;
          return true;
        });
        }
        return res.json({ state, hasProfile });
      }
      return res.json({ state: DEFAULT_STATE, hasProfile });
    } catch (err: any) {
      console.error("Error reading data file:", err);
      return res.status(500).json({ error: "Failed to load tracker state" });
    }
  });

  app.post("/api/save", (req, res) => {
    try {
      const state = req.body;
      if (!state) {
        return res.status(400).json({ error: "State payload required" });
      }
      fs.writeFileSync(USER_DATA_FILE, JSON.stringify(state, null, 2), "utf8");
      return res.json({ success: true });
    } catch (err: any) {
      console.error("Error writing data file:", err);
      return res.status(500).json({ error: "Failed to save tracker state" });
    }
  });

  app.post("/api/auto-sync/start", async (req, res) => {
    try {
      const result = await startAutoSync();
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: "Failed to start auto-sync" });
    }
  });

  app.post("/api/auto-sync/stop", (req, res) => {
    res.json(stopAutoSync());
  });

  app.get("/api/settings", (req, res) => {
    res.json(getCustomSettings());
  });

  app.post("/api/settings", express.json(), (req, res) => {
    const settings = getCustomSettings();
    const updated = { ...settings, ...req.body };
    if (req.body.autoSync) {
        updated.autoSync.intervalMinutes = Math.max(1, parseInt(req.body.autoSync.intervalMinutes) || 5);
    }
    setCustomSettings(updated);
    res.json({ success: true, settings: updated });
  });

  app.get("/api/auto-sync/status", (req, res) => {
    res.json({ isRunning: !!browserInst, isSyncing: isAutoSyncing, lastSyncedAt: (fs.existsSync(PIRATE_PROFILE_FILE) ? new Date(fs.statSync(PIRATE_PROFILE_FILE).mtimeMs).toISOString() : null) });
  });

  app.post("/api/import-profile", (req, res) => {
    try {
      const payload = req.body;
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({ error: "Invalid profile payload structure." });
      }

      fs.writeFileSync(PIRATE_PROFILE_FILE, JSON.stringify(payload, null, 2), "utf8");
      console.log(`\x1b[32m[Import]\x1b[0m Successfully received and saved imported Sea of Thieves profile for ${payload.gamertag || "Unknown Pirate"}!`);

      const mapped = mapSotImportedData(payload);
      return res.json({
        success: true,
        message: `Successfully imported profile for ${mapped.pirateName}!`,
        pirateName: mapped.pirateName
      });
    } catch (err: any) {
      console.error("Failed to write imported Sea of Thieves profile:", err);
      return res.status(500).json({ error: `Failed to store imported profile: ${err.message || err}` });
    }
  });

  app.get("/api/sot-sync", async (req, res) => {

    let importedData: any = null;
    let hasImported = false;
    let mtimeMs = 0;
    if (fs.existsSync(PIRATE_PROFILE_FILE)) {
      try {
        const stats = fs.statSync(PIRATE_PROFILE_FILE);
        mtimeMs = stats.mtimeMs;
        if (stats.size > 0) {
          const rawImport = fs.readFileSync(PIRATE_PROFILE_FILE, "utf8");
          importedData = mapSotImportedData(JSON.parse(rawImport));
          hasImported = true;
        }
      } catch (e) {
        console.error("Error loading previously imported profile file:", e);
      }
    }

    if (hasImported && importedData) {
      return res.json({
        success: true,
        source: "imported_profile",
        message: "Successfully loaded custom imported Sea of Thieves profile data.",
        data: importedData,
        syncedAt: new Date(mtimeMs).toISOString(),
        hasProfile: true,
        catalogReady: isCatalogReady()
      });
    }

    return res.json({
      success: false,
      source: "offline_mock",
      message: "No manual sync profile found. Use the Live Bookmarklet method above to sync your Sea of Thieves data.",
      data: mapSotImportedData(JSON.parse(JSON.stringify(MOCK_SOT_DATA))),
      hasProfile: false,
      catalogReady: isCatalogReady()
    });
  });

  app.post("/api/analyze-session", async (req, res) => {
    try {
      const { baselineSnapshot, currentSnapshot, historyArray, sessionStartTime } = req.body;
      
      const currSnap = currentSnapshot || {};
      const baseSnap = baselineSnapshot || {};
      
      let durationMinutes = 0;
      if (sessionStartTime) {
        const start = new Date(sessionStartTime).getTime();
        const end = Date.now();
        durationMinutes = Math.max(1, Math.round((end - start) / 60000));
      }

      const parseNum = (v: any) => parseInt(String(v).replace(/[^0-9]/g, ""), 10) || 0;
      const goldEarned = Math.max(0, parseNum(currSnap.gold) - parseNum(baseSnap.gold)) || 0;
      const doubloonsEarned = Math.max(0, parseNum(currSnap.doubloons) - parseNum(baseSnap.doubloons)) || 0;
      const ancientCoinsEarned = Math.max(0, parseNum(currSnap.ancient_coins) - parseNum(baseSnap.ancient_coins)) || 0;

      const factionAdvancement: any[] = [];
      const currFactions = currSnap.factions || {};
      const baseFactions = baseSnap.factions || {};
      
      for (const [faction, currentLevel] of Object.entries(currFactions)) {
        const baseLevel = baseFactions[faction] || currentLevel;
        const gained = (currentLevel as number) - (baseLevel as number);
        if (gained > 0) {
          factionAdvancement.push({
            faction,
            levels_gained: gained,
            new_level: currentLevel
          });
        }
      }

      // Match by canonicalKey, not raw name equality: the same commendation's display name can
      // shift slightly between syncs (e.g. once the SoTDB catalog caches finish warming up and a
      // catalog name is substituted for the raw profile name — see mapSotImportedData). Exact
      // string matching here was treating that harmless rename as "not found in baseline", which
      // made already-completed commendations pop up as "new" the moment a session started.
      const formatUnlocks = (currArr: any[], baseArr: any[]) => {
        const results: string[] = [];
        for (const curr of (currArr || [])) {
           const currName = typeof curr === 'string' ? curr : curr.name;
           const currKey = canonicalKey(currName);
           const baseItem = (baseArr || []).find((b: any) => canonicalKey(typeof b === 'string' ? b : b.name) === currKey);
           const baseCompleted = baseItem ? (typeof baseItem === 'string' ? true : baseItem.completed) : false;
           const currCompleted = typeof curr === 'string' ? true : curr.completed;

           if (currCompleted && !baseCompleted) {
             results.push(currName);
           }
        }
        return results;
      };

      const newCommendations = formatUnlocks(currSnap.commendations, baseSnap.commendations);
      const newAchievements = formatUnlocks(currSnap.achievements, baseSnap.achievements);

      let goldVsAverage = "First session recorded";
      let performanceNotes = "This is your first recorded session.";

      if (historyArray && historyArray.length > 0) {
        let totalGold = 0;
        let validSessions = 0;
        for (const session of historyArray) {
          if (session?.current_session?.exclude_from_average) continue;
          if (session?.current_session?.currencies_earned?.gold !== undefined) {
            totalGold += session.current_session.currencies_earned.gold;
            validSessions++;
          }
        }
        
        if (validSessions > 0) {
          const avgGold = totalGold / validSessions;
          if (avgGold === 0) {
             if (goldEarned > 0) {
               goldVsAverage = "Above average (+∞%)";
             } else {
               goldVsAverage = "Average (+0%)";
             }
          } else {
             const pctDiff = ((goldEarned - avgGold) / avgGold) * 100;
             const sign = pctDiff > 0 ? "+" : "";
             goldVsAverage = `${sign}${pctDiff.toFixed(1)}% ${pctDiff >= 0 ? "above" : "below"} average`;
          }
          performanceNotes = `You earned ${goldEarned.toLocaleString()} gold this session, compared to your historical average of ${Math.round(totalGold/validSessions).toLocaleString()}.`;
        }
      }

      const responseObj = {
        current_session: {
          status: "completed",
          timestamp: new Date().toISOString(),
          duration_minutes: durationMinutes,
          notes: "",
          exclude_from_average: false,
          currencies_earned: { 
            gold: goldEarned, 
            doubloons: doubloonsEarned, 
            ancient_coins: ancientCoinsEarned 
          },
          faction_advancement: factionAdvancement,
          new_unlocks: {
            commendations: newCommendations,
            achievements: newAchievements
          }
        },

      };
      
      return res.json(responseObj);
    } catch (err: any) {
      console.error("Error running session analysis:", err);
      return res.status(500).json({ error: "Error running session analysis" });
    }
  });

  app.get("/api/calendar", async (req, res) => {
    try {
      const force = req.query.refresh === "true";
      const events = await scrapeCalendarEvents(force);
      const stats = fs.existsSync(CALENDAR_FILE) ? fs.statSync(CALENDAR_FILE) : null;
      return res.json({
        success: true,
        events,
        lastFetchedAt: stats ? new Date(stats.mtimeMs).toISOString() : new Date().toISOString()
      });
    } catch (err: any) {
      console.error("Error in /api/calendar route:", err);
      return res.status(500).json({ success: false, error: "Failed to load calendar events" });
    }
  });

  app.post("/api/calendar/sync", async (req, res) => {
    try {
      const events = await scrapeCalendarEvents(true);
      return res.json({
        success: true,
        events,
        lastFetchedAt: new Date().toISOString()
      });
    } catch (err: any) {
      console.error("Error in /api/calendar/sync route:", err);
      return res.status(500).json({ success: false, error: "Failed to sync calendar events" });
    }
  });

  app.post("/api/admin/force-recache", async (req, res) => {
    try {
      console.log(`\x1b[35m[System]\x1b[0m Forcing re-cache of Calendar and SoTDB items...`);
      await scrapeCalendarEvents(true);
      await syncAdventuresAtSea(true);
      await syncTallTales(true);
      await syncCreatorCrew(true);
      await scrapeSotdbMilestonesOnStartup(true);
      await syncAllCommendationGradesFromSotdb(true);
      
      // Clear rewards cache
      sotdbRewardsCache.clear();
      if (fs.existsSync(SOTDB_REWARDS_CACHE_FILE)) {
        fs.unlinkSync(SOTDB_REWARDS_CACHE_FILE);
      }

      console.log(`\x1b[35m[System]\x1b[0m Re-cache complete! Age reset to 0 days.`);
      return res.json({ success: true, message: "Re-cache complete. Check terminal for details." });
    } catch (err: any) {
      console.error("Error forcing re-cache:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get("/api/sotdb/milestones", (req, res) => {
    return res.json({
      success: true,
      count: sotdbMilestonesSet.size,
      milestones: Array.from(sotdbMilestonesSet)
    });
  });

  app.get("/api/sotdb/rewards", async (req, res) => {
    try {
      const q = (req.query.q || req.query.name || "").toString().trim();
      if (!q) {
        return res.status(400).json({ success: false, error: "Missing search query parameter 'q'" });
      }
      const data = await scrapeSotdbRewards(q);
      return res.json({ success: true, data });
    } catch (err: any) {
      console.error("Error in /api/sotdb/rewards:", err);
      return res.status(500).json({ success: false, error: err.message || "Failed to fetch rewards" });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    console.log(`\x1b[36m[Server]\x1b[0m Setting up Vite middleware for development...`);
    const vite = await createViteServer({
      server: { 
        middlewareMode: true,
        watch: {
          ignored: ['**/datanode_modulesdist/**']
        }
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log(`\x1b[36m[Server]\x1b[0m Serving production static assets from dist/...`);
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    const pirateArt = `
\x1b[36m
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣀⠀⠤⠴⠶⡇⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣠⣶⣾⣿⡟⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠂⠉⡇⠀⠀⠀⢰⣿⣿⣿⣿⣧⠀⠀⢀⣄⣀⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⢠⣶⣶⣷⠀⠀⠀⠸⠟⠁⠀⡇⠀⠀⠀⠀⠀⢹⠀⠀⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠘⠟⢹⣋⣀⡀⢀⣤⣶⣿⣿⣿⣿⣿⡿⠛⣠⣼⣿⡟⠀⠀⠀⠀
⠀⠀⠀⠀⠀⣴⣾⣿⣿⣿⣿⢁⣾⣿⣿⣿⣿⣿⣿⡿⢁⣾⣿⣿⣿⠁⠀⠀⠀⠀
⠀⠀⠀⠀⠸⣿⣿⣿⣿⣿⣿⢸⣿⣿⣿⣿⣿⣿⣿⡇⢸⣿⣿⣿⠿⠇⠀⠀⠀⠀
⠀⠀⠀⠳⣤⣙⠟⠛⢻⠿⣿⠸⣿⣿⣿⣿⣿⣿⣿⣇⠘⠉⠀⢸⠀⢀⣠⠀⠀⠀
⠀⠀⠀⠀⠈⠻⣷⣦⣼⠀⠀⠀⢻⣿⣿⠿⢿⡿⠿⣿⡄⠀⠀⣼⣷⣿⣿⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠈⣿⣿⣿⣶⣄⡈⠉⠀⠀⢸⡇⠀⠀⠉⠂⠀⣿⣿⣿⣧⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠘⣿⣿⣿⣿⣿⣷⣤⣀⣸⣧⣠⣤⣴⣶⣾⣿⣿⣿⡿⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⠇⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠘⢿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⠿⠟⠛⠉⠀⠀⠀⠀
⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠈⠉⠉⠉⠉⠉⠉⠉⠉⠉⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀
     Sea of Thieves Companion
\x1b[0m`;
    console.log(pirateArt);
    console.log(`\x1b[32m[Success]\x1b[0m Sea of Thieves Goal Tracker Server running on port ${PORT}`);

    console.log(`\x1b[36m[Server]\x1b[0m Initiating startup check for SoTDB.gg Milestones (https://sotdb.gg/category/85/milestones/?view=cards)...`);
    scrapeSotdbMilestonesOnStartup().catch(err => console.error("[Server] Startup SoTDB milestones check error:", err));

    console.log(`\x1b[36m[Server]\x1b[0m Initiating startup calendar parse for Rare Thief Calendar...`);
    scrapeCalendarEvents().catch(err => console.error("[Server] Startup calendar scrape error:", err));

    const config = getCustomSettings();
    if (config.autoSync?.autoStart) {
      console.log(`\x1b[36m[Server]\x1b[0m Auto-start config is true. Launching Auto-Sync in background...`);
      startAutoSync().catch(err => console.error("Failed to auto-start sync:", err));
    }
  });
}

startServer().catch((err) => {
  console.error("Failed to start full-stack server:", err);
});
