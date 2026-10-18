import React, { useState, useMemo } from "react";
import { Award, ChevronDown, ChevronRight, Search, Check, Lock, Info, ExternalLink, Pin, Coins, Skull, Shield, Swords, Compass, Flame, Crown, Fish, Beer, Video } from "lucide-react";
import { PinnedAchievement, SotProfileData, TrackerState } from "../../types";
import MultiSelectDropdown from "../ui/MultiSelectDropdown";
import SingleSelectDropdown from "../ui/SingleSelectDropdown";
import AchievementIcon from "../ui/AchievementIcon";
import { CommendationLightboxModal } from "./CommendationLightboxModal";
import { motion, AnimatePresence } from "motion/react";
import { decodeHtmlEntities } from "../../utils/html";

export interface AchievementLedgerProps {
  sotData: SotProfileData | null;
  trackerState: TrackerState;
  collapsedSections: Record<string, boolean>;
  toggleSection: (key: string) => void;
  togglePinAchievement: (ach: any, faction?: string) => void;
  updateTrackerState?: (updates: Partial<TrackerState>) => void;
  onRewardsDiscovered?: () => void;
}

export default function AchievementLedger({ sotData, trackerState, collapsedSections, toggleSection, togglePinAchievement, updateTrackerState, onRewardsDiscovered }: AchievementLedgerProps) {

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFactions, setSelectedFactions] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(
    trackerState?.defaultLedgerFilters?.statuses && trackerState.defaultLedgerFilters.statuses.length > 0 
      ? trackerState.defaultLedgerFilters.statuses 
      : ["inprogress"]
  );

  React.useEffect(() => {
    if (trackerState?.defaultLedgerFilters?.statuses && trackerState.defaultLedgerFilters.statuses.length > 0) {
      setSelectedStatuses(trackerState.defaultLedgerFilters.statuses);
    }
  }, [trackerState?.defaultLedgerFilters?.statuses]);

  React.useEffect(() => {
    const handleSetFaction = (e: any) => {
      const val = e.detail;
      setSelectedFactions([val.includes(':') || ["gold_hoarders", "order_of_souls", "merchant_alliance", "reapers_bones", "athenas_fortune", "hunters_call", "bilge_rats", "tall_tales", "creator_crew", "general"].includes(val) ? val : `sub_category:${val}`]);
      if (collapsedSections['vault']) {
         toggleSection('vault');
      }
      const el = document.getElementById('achievement-ledger');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    };
    window.addEventListener('set-ledger-faction', handleSetFaction);
    return () => window.removeEventListener('set-ledger-faction', handleSetFaction);
  }, [collapsedSections, toggleSection]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(trackerState?.defaultLedgerFilters?.types || ["commendation", "achievement"]);
  
  const [sortBy, setSortBy] = useState("progress_desc");
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [selectedLightboxItem, setSelectedLightboxItem] = useState<PinnedAchievement | null>(null);
  
  React.useEffect(() => {
    if (updateTrackerState) {
      updateTrackerState({
        defaultLedgerFilters: {
          ...trackerState?.defaultLedgerFilters,
          statuses: selectedStatuses,
          types: selectedTypes
        }
      });
    }
  }, [selectedStatuses, selectedTypes]);

  const availableSubCategories = React.useMemo(() => {
    return [
      "Secrets of the Banished",
      "Smugglers' Tide",
      "Reapers Rising",
      "Wild Seas",
      "Pirates of Mischief",
      "The Flame Rises",
      "The War Chest",
      "Treasures of Adventure",
      "The Skull of Siren Song",
      "Guilds of Gold",
      "Rowboat Revelry",
      "Chests of Fortune",
      "Sea Forts",
      "Buried Treasures",
      "The Sunken Kingdom",
      "Ashen Winds",
      "Ashen Treasures",
      "Crews of Rage",
      "Legends of the Sea",
      "Mercenary Voyages",
      "Fort of the Damned",
      "Shrouded Spoils",
      "Festival of the Damned",
      "Forsaken Shores",
      "The Cursed Crews",
      "Cursed Sails",
      "The Sunken Curse",
      "Gunpowder Skeletons",
      "Skeleton Thrones"
    ];
  }, []);

  const availableTallTaleGroups = React.useMemo(() => {
    if (!sotData?.achievements) return [];
    const groups = new Map<string, Set<string>>();
    
    sotData.achievements.forEach(a => {
      if ((a.faction || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes("talltales")) {
        const group = a.tallTaleGroup || "Other Tall Tales";
        if (group === "Other Tall Tales") return;
        if (!groups.has(group)) {
          groups.set(group, new Set<string>());
        }
        if (a.subCategory && a.subCategory !== group) {
           groups.get(group)!.add(a.subCategory);
        }
      }
    });
    
    const result: { group: string, subCategories: string[] }[] = [];
    groups.forEach((subs, group) => {
      result.push({ group, subCategories: Array.from(subs).sort() });
    });
    
    const order = ["The Maiden Voyage", "The Shores of Gold", "The Ashen Age", "A Pirate's Life", "The Legend of Monkey Island"];
    return result.sort((a, b) => {
       const idxA = order.indexOf(a.group);
       const idxB = order.indexOf(b.group);
       if (idxA !== -1 && idxB !== -1) return idxA - idxB;
       if (idxA !== -1) return -1;
       if (idxB !== -1) return 1;
       return a.group.localeCompare(b.group);
    });
  }, [sotData?.achievements]);

  const hasCreatorCrew = React.useMemo(() => {
    return (sotData?.achievements || []).some(a => (a.faction || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes("creatorcrew"));
  }, [sotData?.achievements]);


  const isLegacyAchievement = (ach: { name: string; description?: string }) => {
    const name = ach.name.toLowerCase();
    const desc = (ach.description || "").toLowerCase();
    return name.includes("(legacy)") || name.includes("[legacy]") || desc.includes("legacy");
  };

  const isItemCommendation = (item: any) => item.isCommendation !== false;

  const getFactionBadgeInfo = (factionStr?: string) => {
    if (!factionStr) return null;
    const s = factionStr.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (s.includes("goldhoarder")) return { name: "Gold Hoarders", icon: <Coins className="w-3.5 h-3.5" />, styles: { borderColor: '#c8a13a', color: '#c8a13a', backgroundColor: 'rgba(200, 161, 58, 0.1)' } };
    if (s.includes("orderofsoul")) return { name: "Order of Souls", icon: <Skull className="w-3.5 h-3.5" />, styles: { borderColor: '#8c3df5', color: '#8c3df5', backgroundColor: 'rgba(140, 61, 245, 0.1)' } };
    if (s.includes("merchant")) return { name: "Merchant Alliance", icon: <Compass className="w-3.5 h-3.5" />, styles: { borderColor: '#2c83c9', color: '#2c83c9', backgroundColor: 'rgba(44, 131, 201, 0.1)' } };
    if (s.includes("reaper")) return { name: "Reaper's Bones", icon: <Flame className="w-3.5 h-3.5" />, styles: { borderColor: '#d93434', color: '#d93434', backgroundColor: 'rgba(217, 52, 52, 0.1)' } };
    if (s.includes("athena")) return { name: "Athena's Fortune", icon: <Crown className="w-3.5 h-3.5" />, styles: { borderColor: '#12c96b', color: '#12c96b', backgroundColor: 'rgba(18, 201, 107, 0.1)' } };
    if (s.includes("hunter")) return { name: "The Hunter's Call", icon: <Fish className="w-3.5 h-3.5" />, styles: { borderColor: '#16a34a', color: '#16a34a', backgroundColor: 'rgba(22, 163, 74, 0.1)' } };
    if (s.includes("bilge") || s.includes("adventuresatsea")) return { name: "Adventures at Sea", icon: <Beer className="w-3.5 h-3.5" />, styles: { borderColor: '#818cf8', color: '#818cf8', backgroundColor: 'rgba(129, 140, 248, 0.1)' } };
    if (s.includes("servant") || s.includes("flame")) return { name: "Servants of the Flame", icon: <Swords className="w-3.5 h-3.5" />, styles: { borderColor: '#f97316', color: '#f97316', backgroundColor: 'rgba(249, 115, 22, 0.1)' } };
    if (s.includes("guardian") || s.includes("piratelord")) return { name: "Guardians of Fortune", icon: <Shield className="w-3.5 h-3.5" />, styles: { borderColor: '#3b82f6', color: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.1)' } };
    if (s.includes("talltales") || s.includes("talltale")) return { name: "Tall Tales", icon: <Award className="w-3.5 h-3.5" />, styles: { borderColor: '#eab308', color: '#eab308', backgroundColor: 'rgba(234, 179, 8, 0.1)' } };
    if (s.includes("creatorcrew")) return { name: "Creator Crew", icon: <Video className="w-3.5 h-3.5" />, styles: { borderColor: '#ec4899', color: '#ec4899', backgroundColor: 'rgba(236, 72, 153, 0.1)' } };
    return null;
  };

  const checkIsCompleted = (ach: any) => {
    const currentProgress = ach.progress ?? 0;
    const isMultiGrade = ach.grades && ach.grades.length >= 2;
    let maxProgress = ach.maxProgress ?? 1;
    if (isMultiGrade) {
      maxProgress = parseInt(String(ach.grades![ach.grades!.length - 1].requirement).replace(/,/g, ""));
      if (isNaN(maxProgress) || maxProgress === 0) maxProgress = ach.maxProgress ?? 1;
    }
    return currentProgress >= maxProgress;
  };

  const [showLimit, setShowLimit] = useState(10);
  
  const baseValidAchievements = React.useMemo(() => {
    if (!sotData?.achievements) return [];
    
    let result = [...sotData.achievements].filter(a => !a.name.toLowerCase().includes("sailor of the shores of gold"));
    const seenNames = new Set<string>();
    const seenIds = new Set<string>();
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
      "tall tales completed", "cannons fired", "emissary value earned", "gold earned as an emissary",
      "gold earned", "ancient coins earned", "ships sunk", "ship sunk", "pirates defeated",
      "emissary ledgers", "gold hoarder", "order of souls", "merchant alliance", "reapers bones", "athenas fortune", "hunters call", "sea dogs", "bilge rats"
    ];

    return result.filter((ach) => {
      const nameKey = ach.name.toLowerCase().trim();
      const idKey = ach.id.toLowerCase();
      const factionKey = (ach.faction || "").toLowerCase();

      if (nameKey.includes("milestone") || idKey.includes("milestone") || factionKey.includes("milestone")) return false;
      if (!ach.description || ach.description.trim() === "") return false;
      if (nameKey.endsWith(" title") || nameKey === "title") return false;
      
      if (factionKey === "general" || factionKey === "" || factionKey === "ship_milestones" || factionKey === "pirate_milestones" || factionKey === "guild_milestones") {
        if (milestoneNameBlacklist.includes(nameKey) || 
            nameKey.startsWith("minutes spent ") || 
            nameKey.startsWith("times sunk") || 
            nameKey.startsWith("nautical miles ") ||
            nameKey.startsWith("ships sunk") ||
            nameKey.startsWith("skeletons defeated") ||
            nameKey.includes("provisions") ||
            nameKey.includes("days at sea") ||
            nameKey.includes("islands visited")) {
          return false;
        }
      }

      if (seenNames.has(nameKey) || seenIds.has(ach.id)) return false;
      seenNames.add(nameKey);
      seenIds.add(ach.id);
      return true;
    });
  }, [sotData?.achievements]);

  const { completedCategories, completedSubCategories } = React.useMemo(() => {
    if (!baseValidAchievements.length) return { completedCategories: new Set<string>(), completedSubCategories: new Set<string>() };
    
    // Ignore legacy achievements for the sake of 100% completion checks
    const all = baseValidAchievements.filter(ach => !isLegacyAchievement(ach));
    
    const isAllComplete = (arr: any[]) => {
      if (arr.length === 0) return false;
      const hasInProgress = arr.some(ach => !checkIsCompleted(ach));
      return !hasInProgress;
    };
    
    const factions = ["goldhoarder", "orderofsoul", "merchant", "reaper", "athena", "hunter", "bilgerats", "adventuresatsea", "talltales", "creatorcrew"];
    const compCats = new Set<string>();
    
    const factionMapping: Record<string, string> = {
      "goldhoarder": "gold_hoarders",
      "orderofsoul": "order_of_souls",
      "merchant": "merchant_alliance",
      "reaper": "reapers_bones",
      "athena": "athenas_fortune",
      "hunter": "hunters_call",
      "bilgerats": "bilge_rats",
      "adventuresatsea": "bilge_rats",
      "talltales": "tall_tales",
      "creatorcrew": "creator_crew"
    };
    
    for (const fac of factions) {
      const achs = all.filter(a => {
        const f = (a.faction || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (fac === "bilgerats" || fac === "adventuresatsea") return f.includes("bilge") || f.includes("adventuresatsea");
        return f.includes(fac);
      });
      if (isAllComplete(achs)) {
        compCats.add(factionMapping[fac]);
      }
    }
    
    const genAchs = all.filter(a => !a.faction);
    if (isAllComplete(genAchs)) compCats.add("general");
    
    const compSubCats = new Set<string>();
    const advAchs = all.filter(a => {
      const f = (a.faction || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return f.includes("bilge") || f.includes("adventuresatsea");
    });
    
    for (const sub of availableSubCategories) {
      const subAchs = advAchs.filter(a => {
         const cleanAch = (a.subCategory || '').toLowerCase().replace(/[^a-z0-9]/g, '');
         const cleanSub = sub.toLowerCase().replace(/[^a-z0-9]/g, '');
         return cleanAch === cleanSub;
      });
      if (isAllComplete(subAchs)) compSubCats.add(sub);
    }
    
    const ttAchs = all.filter(a => {
      const f = (a.faction || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return f.includes("talltale");
    });
    
    if (ttAchs.length > 0 && isAllComplete(ttAchs)) compCats.add("tall_tales");

    for (const ttg of availableTallTaleGroups) {
      const ttgAchs = ttAchs.filter(a => {
         const cleanAch = (a.tallTaleGroup || '').toLowerCase().replace(/[^a-z0-9]/g, '');
         const cleanGroup = ttg.group.toLowerCase().replace(/[^a-z0-9]/g, '');
         return cleanAch === cleanGroup;
      });
      if (isAllComplete(ttgAchs)) compCats.add(`talltale_group:${ttg.group}`);
      
      for (const sub of ttg.subCategories) {
        const subAchs = ttgAchs.filter(a => {
           const cleanAch = (a.subCategory || '').toLowerCase().replace(/[^a-z0-9]/g, '');
           const cleanSub = sub.toLowerCase().replace(/[^a-z0-9]/g, '');
           return cleanAch === cleanSub;
        });
        if (isAllComplete(subAchs)) compSubCats.add(sub);
      }
    }
    
    return { completedCategories: compCats, completedSubCategories: compSubCats };
  }, [baseValidAchievements, availableSubCategories, availableTallTaleGroups]);

  const pinnedIds = new Set(trackerState.pinnedAchievements.map(p => p.id));
  const filteredAndSortedAchievements = React.useMemo(() => {
    let result = [...baseValidAchievements];

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      result = result.filter((ach) =>
        ach.name.toLowerCase().includes(term) || (ach.description || "").toLowerCase().includes(term)
      );
    }

    if (selectedFactions.length > 0) {
      result = result.filter((ach) => {
        const facRaw = (ach.faction || "general").toLowerCase().replace(/[^a-z0-9]/g, "");
        
        const subCatMatch = selectedFactions.some(sf => {
           if (sf.startsWith('sub_category:')) {
             const cleanSf = sf.replace('sub_category:', '').toLowerCase().replace(/[^a-z0-9]/g, '');
             const cleanAch = (ach.subCategory || '').toLowerCase().replace(/[^a-z0-9]/g, '');
             return cleanAch === cleanSf;
           }
           return false;
        });
        
        if (selectedFactions.includes("tall_tales") && (facRaw.includes("talltales") || facRaw.includes("talltale"))) {
           return true;
        }

        const tallTaleGroupMatch = selectedFactions.some(sf => {
           if (sf.startsWith('talltale_group:')) {
             const cleanSf = sf.replace('talltale_group:', '').toLowerCase().replace(/[^a-z0-9]/g, '');
             const cleanAch = (ach.tallTaleGroup || '').toLowerCase().replace(/[^a-z0-9]/g, '');
             return cleanAch === cleanSf;
           }
           return false;
        });

        if (tallTaleGroupMatch) return true;

        if (selectedFactions.includes("bilge_rats") && (facRaw.includes("bilgerats") || facRaw.includes("adventuresatsea"))) {
           return true;
        }

        if (subCatMatch) return true;

        return selectedFactions.some((sf) => {
          if (sf.startsWith('sub_category:')) return false;
          if (sf.startsWith('talltale_group:')) return false;
          if (sf === 'tall_tales') return false;
          const sfClean = sf.toLowerCase().replace(/[^a-z0-9]/g, "");
          return facRaw.includes(sfClean) || sfClean.includes(facRaw);
        });
      });
    }

    result = result.filter((ach) => {
      const isCompleted = checkIsCompleted(ach);
      if (selectedStatuses.includes("completed") && isCompleted) return true;
      if (selectedStatuses.includes("inprogress") && !isCompleted) return true;
      return false;
    });

    const hasLegacyOption = selectedTypes.includes("legacy");
    result = result.filter((ach) => {
      const isComm = isItemCommendation(ach);
      const isLegacy = isLegacyAchievement(ach);
      if (isLegacy && !hasLegacyOption) return false;
      
      const hasCommOption = selectedTypes.includes("commendation");
      const hasAchOption = selectedTypes.includes("achievement");
      
      if (hasCommOption || hasAchOption || hasLegacyOption) {
        let match = false;
        if (hasCommOption && isComm) match = true;
        if (hasAchOption && !isComm) match = true;
        if (hasLegacyOption && isLegacy) match = true;
        return match;
      }
      return !isLegacy;
    });

    const getProgressPercent = (ach: any) => {
      const currentProgress = ach.progress ?? 0;
      const isMultiGrade = ach.grades && ach.grades.length >= 2;
      let maxProgress = ach.maxProgress ?? 1;
      if (isMultiGrade) {
        maxProgress = parseInt(String(ach.grades[ach.grades.length - 1].requirement).replace(/,/g, ""));
        if (isNaN(maxProgress) || maxProgress === 0) maxProgress = ach.maxProgress ?? 1;
      }
      const isCompleted = currentProgress >= maxProgress;
      if (isCompleted) return 100;
      
      let pct = Math.min(100, Math.floor((currentProgress / maxProgress) * 100));
      if (pct === 100 && currentProgress < maxProgress) pct = 99;
      return pct;
    };

    if (sortBy === "name_asc") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === "progress_desc") {
      result.sort((a, b) => {
        const diff = getProgressPercent(b) - getProgressPercent(a);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name);
      });
    } else if (sortBy === "progress_asc") {
      result.sort((a, b) => {
        const diff = getProgressPercent(a) - getProgressPercent(b);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name);
      });
    }

    return result;
  }, [sotData?.achievements, searchTerm, selectedFactions, selectedStatuses, selectedTypes, sortBy]);

  return (
    <section id="achievement-ledger" className={`bg-[var(--bg-app)] border border-[var(--border)] rounded-sm shadow-md transition-opacity duration-300 ${collapsedSections['vault'] ? 'opacity-40 hover:opacity-100' : 'opacity-100'}`}>
      <div
        className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 min-h-[48px] flex justify-between items-center cursor-pointer hover:bg-[var(--border)]/50 transition"
        onClick={() => toggleSection('vault')}
      >
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[var(--accent)]" />
          <span className="text-base font-bold text-[var(--text-main)] uppercase tracking-widest font-mono">
            Commendations & Achievements ({filteredAndSortedAchievements.length})
          </span>
        </div>
        <ChevronDown className={`w-5 h-5 text-[var(--text-muted)] transition-transform ${collapsedSections['vault'] ? '-rotate-90' : ''}`} />
      </div>

      <AnimatePresence>
        {!collapsedSections['vault'] && (
          <motion.div
            initial={{ height: 0, opacity: 0, overflow: "hidden" }}
            animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
            exit={{ height: 0, opacity: 0, overflow: "hidden" }}
            className=""
          >
            <div className="p-5 sm:p-7 space-y-7">
              
              <div className="flex flex-col gap-4 p-5 bg-[var(--bg-card)] border border-[var(--border)] rounded-sm shadow-sm w-full">
                <div className="flex flex-col md:flex-row gap-4 w-full">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                    <input 
                      type="text" 
                      placeholder="Search commendations..." 
                      className="w-full h-[42px] box-border pl-9 pr-4 py-2 bg-[var(--bg-dark)] border border-[var(--border)] focus:border-[var(--accent)] rounded-sm text-base text-[var(--text-main)] outline-none font-mono placeholder:text-[var(--text-muted)]/50 transition-colors"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <div className="w-full md:w-48">
                    <SingleSelectDropdown
                      label="Show"
                      options={[
                        { value: "10", label: "10 items" },
                        { value: "30", label: "30 items" },
                        { value: "50", label: "50 items" },
                        { value: "100", label: "100 items" },
                        { value: "all", label: "All items" }
                      ]}
                      selectedValue={showLimit === 9999 ? "all" : showLimit.toString()}
                      onChange={(val) => setShowLimit(val === "all" ? 9999 : parseInt(val))}
                      isOpen={openDropdown === "limit"}
                      onToggle={() => setOpenDropdown(openDropdown === "limit" ? null : "limit")}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full">
                  <MultiSelectDropdown
                    label="Category Filters"
                    options={[
                      { value: "gold_hoarders", label: "Gold Hoarders", completed: completedCategories.has("gold_hoarders") },
                      { value: "order_of_souls", label: "Order of Souls", completed: completedCategories.has("order_of_souls") },
                      { value: "merchant_alliance", label: "Merchant Alliance", completed: completedCategories.has("merchant_alliance") },
                      { value: "reapers_bones", label: "Reaper's Bones", completed: completedCategories.has("reapers_bones") },
                      { value: "athenas_fortune", label: "Athena's Fortune", completed: completedCategories.has("athenas_fortune") },
                      { value: "hunters_call", label: "Hunter's Call", completed: completedCategories.has("hunters_call") },
                      { value: "servants_of_the_flame", label: "Servants of the Flame", completed: completedCategories.has("servants_of_the_flame") },
                      { value: "guardians_of_fortune", label: "Guardians of Fortune", completed: completedCategories.has("guardians_of_fortune") },
                      { 
                        value: "bilge_rats", 
                        label: "Adventures at Sea",
                        completed: completedCategories.has("bilge_rats"),
                        subOptions: availableSubCategories.map(sub => ({ value: `sub_category:${sub}`, label: sub, completed: completedSubCategories.has(sub) }))
                      },
                      { 
                        value: "tall_tales", 
                        label: "Tall Tales",
                        completed: completedCategories.has("tall_tales"),
                        subOptions: availableTallTaleGroups.map(ttg => ({
                           value: `talltale_group:${ttg.group}`,
                           label: ttg.group,
                           unselectableParent: ttg.subCategories.length > 0,
                           completed: completedCategories.has(`talltale_group:${ttg.group}`),
                           subOptions: ttg.subCategories.length > 0 ? ttg.subCategories.map(sub => ({
                             value: `sub_category:${sub}`,
                             label: sub,
                             completed: completedSubCategories.has(sub)
                           })) : undefined
                        }))
                      },
                      ...(hasCreatorCrew ? [{ value: "creator_crew", label: "Creator Crew", completed: completedCategories.has("creator_crew") }] : []),
                      { value: "general", label: "General", completed: completedCategories.has("general") }
                    ]}
                    selectedValues={selectedFactions}
                    onChange={setSelectedFactions}
                    isOpen={openDropdown === "factions"}
                    onToggle={() => setOpenDropdown(openDropdown === "factions" ? null : "factions")}
                  />
                  <MultiSelectDropdown
                    label="Type Filters"
                    options={[
                      { value: "commendation", label: "Commendations" },
                      { value: "achievement", label: "Achievements" },
                      { value: "legacy", label: "Legacy" }
                    ]}
                    selectedValues={selectedTypes}
                    onChange={setSelectedTypes}
                    isOpen={openDropdown === "types"}
                    onToggle={() => setOpenDropdown(openDropdown === "types" ? null : "types")}
                    hideClearAll
                    hideAllOption
                  />
                  <MultiSelectDropdown
                    label="Status Filters"
                    options={[
                      { value: "inprogress", label: "In Progress" },
                      { value: "completed", label: "Completed" }
                    ]}
                    selectedValues={selectedStatuses}
                    onChange={setSelectedStatuses}
                    isOpen={openDropdown === "statuses"}
                    onToggle={() => setOpenDropdown(openDropdown === "statuses" ? null : "statuses")}
                    hideClearAll
                    hideAllOption
                  />
                  <SingleSelectDropdown
                    label="Sort By..."
                    options={[
                      { value: "progress_desc", label: "Progress (High to Low)" },
                      { value: "progress_asc", label: "Progress (Low to High)" },
                      { value: "name_asc", label: "A-Z" }
                    ]}
                    selectedValue={sortBy}
                    onChange={setSortBy}
                    isOpen={openDropdown === "sort"}
                    onToggle={() => setOpenDropdown(openDropdown === "sort" ? null : "sort")}
                  />
                </div>
              </div>

              {filteredAndSortedAchievements.length === 0 ? (
                <div className="text-center py-20 bg-[var(--bg-dark)]/30 border border-[var(--border)] border-dashed rounded-sm text-[var(--text-muted)]/80 space-y-2">
                  <Search className="w-8 h-8 mx-auto opacity-35 text-[var(--accent)]" />
                  <p className="text-base font-mono uppercase text-[var(--text-muted)]">No Commendations Found</p>
                  <p className="text-base max-w-sm mx-auto px-4">
                    Clear your active filters or try a different search term to surface available commendations.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 min-[1024px]:grid-cols-3 gap-4">
                  {filteredAndSortedAchievements.slice(0, showLimit).map((ach) => {
                    const isPinned = pinnedIds.has(ach.id);
                    const currentProgress = ach.progress ?? 0;
                    const isMultiGrade = ach.grades && ach.grades.length >= 2;
                    let maxProgress = ach.maxProgress ?? 1;
                    if (isMultiGrade) {
                      maxProgress = parseInt(String(ach.grades![ach.grades!.length - 1].requirement).replace(/,/g, ""));
                      if (isNaN(maxProgress) || maxProgress === 0) maxProgress = ach.maxProgress ?? 1;
                    }
                    const isCompleted = currentProgress >= maxProgress;
                    let progressPercent = Math.min(100, Math.floor((currentProgress / maxProgress) * 100));
                    if (isCompleted) progressPercent = 100;
                    else if (progressPercent === 100 && currentProgress < maxProgress) progressPercent = 99;

                    return (
                      <div
                        key={ach.id}
                        onClick={() => setSelectedLightboxItem(ach)}
                        className={`p-4 rounded-sm border transition cursor-pointer group/card ${
                          isPinned
                            ? "bg-[var(--bg-app)] border-[var(--accent)]/60 shadow-inner hover:border-[var(--accent)]"
                            : "bg-[var(--bg-app)] border-[var(--border)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-card)]/50"
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex gap-3 items-start flex-1 min-w-0">
                            <AchievementIcon ach={ach} className="w-11 h-11 shrink-0 mt-1" onClick={() => setSelectedLightboxItem(ach)} />
                            <div className="space-y-1 flex-1 min-w-0">
                              {(() => {
                                const badge = getFactionBadgeInfo(ach.faction);
                                if (badge) {
                                  return (
                                    <div className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap">
                                      <span className="font-mono text-base px-1.5 py-0.5 border uppercase inline-flex items-center gap-1 rounded-sm leading-none shrink-0" style={badge.styles}>
                                        {badge.icon} <span className="translate-y-[1px]">{badge.name}</span>
                                      </span>
                                      {ach.tallTaleGroup && badge.name === "Tall Tales" && (
                                        <span className="font-mono text-base px-1.5 py-0.5 border uppercase inline-flex items-center rounded-sm leading-none shrink min-w-0 truncate" style={{ borderColor: '#d97706', color: '#d97706', backgroundColor: 'rgba(217, 119, 6, 0.1)' }} title={ach.tallTaleGroup}>
                                          <span className="translate-y-[1px] truncate inline-block w-full">{ach.tallTaleGroup}</span>
                                        </span>
                                      )}
                                      {ach.subCategory && badge.name === "Adventures at Sea" && (
                                        <span className="font-mono text-base px-1.5 py-0.5 border uppercase inline-flex items-center rounded-sm leading-none shrink min-w-0 truncate" style={{ borderColor: '#6366f1', color: '#6366f1', backgroundColor: 'rgba(99, 102, 241, 0.1)' }} title={ach.subCategory}>
                                          <span className="translate-y-[1px] truncate inline-block w-full">{ach.subCategory}</span>
                                        </span>
                                      )}
                                    </div>
                                  );
                                }
                                return (
                                  <span className="text-base uppercase tracking-wider text-[var(--text-muted)]/80 bg-[var(--bg-dark)] px-1.5 py-0.5 rounded-sm font-mono border border-[var(--border)] inline-block leading-none">
                                    <span className="translate-y-[1px] inline-block">{ach.faction ? ach.faction.replace(/_/g, " ") : "General"}</span>
                                  </span>
                                );
                              })()}
                              <h4 className="text-base font-bold text-[var(--text-main)] uppercase tracking-tight mt-1 font-mono truncate" title={decodeHtmlEntities(ach.name)}>
                                <a
                                  href={`https://sotdb.gg/search/?q=${encodeURIComponent(ach.name).replace(/%20/g, "+")}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="hover:text-[var(--accent)] transition-colors duration-150 inline-flex items-center gap-1.5 group max-w-full cursor-pointer"
                                  title="View on SoTDB.gg"
                                >
                                  <span className="border-b border-dashed border-transparent group-hover:border-[var(--accent)] truncate">
                                    {decodeHtmlEntities(ach.name)}
                                  </span>
                                  <ExternalLink className="w-3 h-3 text-[var(--text-muted)]/80 group-hover:text-[var(--accent)] transition-colors shrink-0" />
                                </a>
                              </h4>
                              <p className="text-base text-[var(--text-muted)] leading-normal truncate">{decodeHtmlEntities(ach.description)}</p>
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePinAchievement(ach);
                            }}
                            className={`p-1.5 rounded-sm transition shrink-0 cursor-pointer ${
                              isPinned
                                ? "bg-[var(--accent)] text-[var(--bg-dark)] hover:bg-yellow-500"
                                : "bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text-main)] hover:border-[var(--border-hover)]"
                            }`}
                            title={isPinned ? "Unpin commendation" : "Pin commendation"}
                          >
                            <Pin className={`w-4 h-4 ${!isPinned ? "rotate-45" : ""}`} />
                          </button>
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-[var(--border)] space-y-1 text-base font-mono">
                          <div className="flex justify-between items-center text-[var(--text-muted)]/80">
                            <span>PROGRESS</span>
                            <span>{currentProgress.toLocaleString()} / {maxProgress.toLocaleString()} ({progressPercent}%)</span>
                          </div>
                          <div className="progress-bg h-1.5 bg-[var(--border)] rounded-sm overflow-hidden relative">
                            {isMultiGrade && ach.grades!.slice(0, -1).map((g: any, i: number) => {
                              const req = parseInt(String(g.requirement).replace(/,/g, ""));
                              if (isNaN(req)) return null;
                              const markerPos = (req / maxProgress) * 100;
                              return (
                                <div 
                                  key={i}
                                  className="absolute top-0 bottom-0 w-0.5 bg-[var(--bg-app)] z-10 opacity-75"
                                  style={{ left: `${markerPos}%` }}
                                />
                              );
                            })}
                            <div className="progress-fill h-full rounded-sm bg-[var(--accent)] relative z-0 transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {selectedLightboxItem && (
        <CommendationLightboxModal
          item={selectedLightboxItem}
          isPinned={pinnedIds.has(selectedLightboxItem.id)}
          onClose={() => setSelectedLightboxItem(null)}
          onTogglePin={(item) => togglePinAchievement(item)}
          onRewardsDiscovered={onRewardsDiscovered}
        />
      )}
    </section>
  );
}
