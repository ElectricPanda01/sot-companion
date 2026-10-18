import React, { useState, useEffect } from "react";
import { HelpCircle, X, Compass, Anchor, Sparkles, MapPin, Navigation, Ship, ArrowLeft, Construction, Info, ChevronRight, Skull, CloudLightning, ExternalLink, ArrowUpLeft, ArrowUpRight, ArrowDownLeft, ArrowDownRight, Flame, ShieldAlert, LifeBuoy, FileText, AlertTriangle, Dices } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { WeaponGenerator } from "./WeaponGenerator";

type InfoTopic = "directory" | "fast_travel" | "black_screens" | "sailor_knowledge" | "support_reports" | "weapon_generator";

export const QuickInfoWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTopic, setActiveTopic] = useState<InfoTopic>("directory");

  const stormTrackerUrl = "https://www.merfolkslullaby.com/map?tab=weather";

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (activeTopic !== "directory") {
          setActiveTopic("directory");
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, activeTopic]);

  const handleOpenModal = () => {
    setActiveTopic("directory");
    setIsOpen(true);
  };

  const fastTravelLocations = [
    {
      region: "North West",
      destination: "Shores of Plenty / Sanctuary Outpost",
      tale: "Wild Rose",
      icon: ArrowUpLeft,
      accentColor: "var(--accent)",
      image: "https://sotdb.gg/media/category_icons/Wild_Rose_icon.png"
    },
    {
      region: "North East",
      destination: "The Wilds / Dagger Tooth & Galleon's Grave",
      tale: "Fate of the Morningstar",
      icon: ArrowUpRight,
      accentColor: "var(--accent)",
      image: "https://sotdb.gg/media/category_icons/The_Fate_of_the_Morningstar_icon.png"
    },
    {
      region: "South West",
      destination: "Plunder Outpost & Discovery Ridge Area",
      tale: "Art of the Trickster",
      icon: ArrowDownLeft,
      accentColor: "var(--accent)",
      image: "https://sotdb.gg/media/category_icons/The_Art_of_the_Trickster_icon.png"
    },
    {
      region: "South East",
      destination: "Ancient Spire Outpost & Devil's Ridge",
      tale: "Legendary Storyteller",
      icon: ArrowDownRight,
      accentColor: "var(--accent)",
      image: "https://sotdb.gg/media/category_icons/The_Legendary_Storyteller_icon.png"
    },
    {
      region: "Center Map",
      destination: "Ancient Isles / Central Sea of Thieves",
      tale: "Stars of a Thief",
      icon: MapPin,
      accentColor: "var(--accent)",
      image: "https://sotdb.gg/media/category_icons/Stars_of_a_Thief_icon.png"
    },
    {
      region: "The Devil's Roar",
      destination: "Morrow's Peak Outpost (Ashen Region)",
      tale: "Heart of Fire",
      icon: Flame,
      accentColor: "var(--accent)",
      image: "https://sotdb.gg/media/category_icons/Heart_of_Fire_quest_icon.png"
    }
  ];

  return (
    <>
      
      <button
        onClick={handleOpenModal}
        className="w-12 h-12 rounded-full shadow-2xl border flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 group cursor-pointer shadow-[0_10px_40px_rgba(0,0,0,1)] bg-[var(--bg-dark)] text-[var(--accent)] border-2 border-[var(--accent)]/80 hover:border-[var(--accent)]"
        title="Quick Info & Reference Guide (?)"
      >
        <div className="relative flex items-center justify-center font-mono font-black text-xl">
          ?
        </div>
      </button>

      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto cursor-pointer"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="relative w-[94%] sm:w-[88%] lg:w-[75%] max-w-4xl max-h-[85vh] flex flex-col bg-[var(--bg-app)] border border-[var(--border-hover)] rounded-md shadow-2xl overflow-hidden font-sans text-[var(--text-main)] cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              
              <div className="p-5 sm:p-6 border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3">
                  {activeTopic !== "directory" ? (
                    <button
                      onClick={() => setActiveTopic("directory")}
                      className="p-2 bg-[var(--bg-dark)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-md text-[var(--accent)] flex items-center gap-1.5 text-base font-mono font-bold transition cursor-pointer"
                      title="Back to Topics"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span className="hidden sm:inline">Topics</span>
                    </button>
                  ) : (
                    <div className="p-2.5 bg-[var(--bg-dark)] border border-[var(--accent)]/30 rounded-md text-[var(--accent)]">
                      <HelpCircle className="w-6 h-6" />
                    </div>
                  )}

                  <div>
                    <h2 className="text-base sm:text-lg font-bold font-mono text-[var(--text-main)] uppercase tracking-wider flex items-center gap-2">
                      <span>Quick Info Directory</span>
                    </h2>
                    <p className="text-base text-[var(--text-muted)] font-mono">
                      {activeTopic === "directory" && "Select a topic below for quick pirate references"}
                      {activeTopic === "fast_travel" && "Tall Tale Quest Table Dive Fast-Travel Locations"}
                      {activeTopic === "black_screens" && "Black Screen Spots (Under Construction)"}
                      {activeTopic === "sailor_knowledge" && "Pirate Multipliers & Utility Cheat Sheet"}
                      {activeTopic === "support_reports" && "Sea of Thieves Official Support Tickets & Player Reporting"}
                      {activeTopic === "weapon_generator" && "Randomly Generate Weapon Loadouts"}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-dark)] transition cursor-pointer"
                  title="Close Modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 sm:p-7 space-y-7 flex-1 overflow-y-auto">
                
                {activeTopic === "directory" && (
                  <div className="space-y-4">
                    <p className="text-base font-mono text-[var(--text-muted)] uppercase tracking-wider font-bold">
                      Select Information Topic:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      
                      <a
                        href={stormTrackerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="group text-left p-4 bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--accent)] rounded-md transition space-y-3 flex flex-col justify-between cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="w-10 h-10 rounded bg-[var(--bg-dark)] border border-cyan-400/30 text-cyan-400 flex items-center justify-center">
                            <CloudLightning className="w-5 h-5 group-hover:scale-110 transition duration-300" />
                          </div>
                          <h3 className="text-lg font-bold font-mono text-[var(--text-main)] group-hover:text-[var(--accent)] transition">
                            Storm Tracker Map
                          </h3>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Interactive Sea of Thieves storm weather tracker map on Merfolk's Lullaby.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between text-base font-mono text-[var(--accent)] font-bold">
                          <span>Open Weather Map</span>
                          <ExternalLink className="w-4 h-4 group-hover:translate-x-0.5 transition" />
                        </div>
                      </a>

                      <button
                        onClick={() => setActiveTopic("fast_travel")}
                        className="group text-left p-4 bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--accent)] rounded-md transition space-y-3 flex flex-col justify-between cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="w-10 h-10 rounded bg-[var(--bg-dark)] border border-emerald-400/30 text-emerald-400 flex items-center justify-center">
                            <Compass className="w-5 h-5 group-hover:rotate-45 transition duration-300" />
                          </div>
                          <h3 className="text-lg font-bold font-mono text-[var(--text-main)] group-hover:text-[var(--accent)] transition">
                            Tall Tale Fast Travel
                          </h3>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Teleport your ship instantly across the map by diving to specific Tall Tales.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between text-base font-mono text-[var(--accent)] font-bold">
                          <span>View Dive Map</span>
                          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                        </div>
                      </button>

                      <button
                        onClick={() => setActiveTopic("sailor_knowledge")}
                        className="group text-left p-4 bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--accent)] rounded-md transition space-y-3 flex flex-col justify-between cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="w-10 h-10 rounded bg-[var(--bg-dark)] border border-amber-400/30 text-amber-400 flex items-center justify-center">
                            <Info className="w-5 h-5 group-hover:rotate-12 transition duration-300" />
                          </div>
                          <h3 className="text-lg font-bold font-mono text-[var(--text-main)] group-hover:text-[var(--accent)] transition">
                            Multipliers &amp; Cheat Sheet
                          </h3>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Emissary Grade values, Gold Rush times &amp; quick voyage rules.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between text-base font-mono text-[var(--accent)] font-bold">
                          <span>View Cheat Sheet</span>
                          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                        </div>
                      </button>

                      <button
                        onClick={() => setActiveTopic("weapon_generator")}
                        className="group text-left p-4 bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--accent)] rounded-md transition space-y-3 flex flex-col justify-between cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="w-10 h-10 rounded bg-[var(--bg-dark)] border border-[var(--accent)]/30 text-purple-400 flex items-center justify-center">
                            <Dices className="w-5 h-5 group-hover:rotate-12 transition duration-300" />
                          </div>
                          <h3 className="text-lg font-bold font-mono text-[var(--text-main)] group-hover:text-[var(--accent)] transition">
                            Random Weapon Generator
                          </h3>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Need a challenge? Spin the wheel to randomize your pirate loadout.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between text-base font-mono text-[var(--accent)] font-bold">
                          <span>Spin Loadout</span>
                          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                        </div>
                      </button>

                      <button
                        onClick={() => setActiveTopic("support_reports")}
                        className="group text-left p-4 bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--accent)] rounded-md transition space-y-3 flex flex-col justify-between cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="w-10 h-10 rounded bg-[var(--bg-dark)] border border-red-500/30 text-red-500 flex items-center justify-center">
                            <LifeBuoy className="w-5 h-5 group-hover:rotate-45 transition duration-300" />
                          </div>
                          <h3 className="text-lg font-bold font-mono text-[var(--text-main)] group-hover:text-[var(--accent)] transition">
                            Support &amp; Player Reports
                          </h3>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Submit Rare support tickets, report toxic players or cheaters &amp; view guidelines.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between text-base font-mono text-[var(--accent)] font-bold">
                          <span>Submit Report / Ticket</span>
                          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                        </div>
                      </button>

                      <div
                        className="group text-left p-4 bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-orange-400 rounded-md transition space-y-3 flex flex-col justify-between cursor-not-allowed"
                      >
                        <div className="space-y-2">
                          <div className="w-10 h-10 rounded bg-[var(--bg-dark)] border border-orange-400/30 text-orange-400 flex items-center justify-center">
                            <Construction className="w-5 h-5 group-hover:rotate-12 transition duration-300" />
                          </div>
                          <h3 className="text-lg font-bold font-mono text-[var(--text-main)] group-hover:text-orange-400 transition">
                            Black Screen Spots
                          </h3>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Spot locations &amp; stuck black screen recovery notes.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between text-base font-mono text-orange-400 font-bold">
                          <span>Under Construction</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTopic === "fast_travel" && (
                  <div className="space-y-5">
                    
                    <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-md p-3.5 text-base text-[var(--text-main)] leading-relaxed flex items-start gap-3">
                      <Compass className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-[var(--accent)]">Quest Table Teleportation:</strong> Vote on a Tall Tale at your ship's Quest Table and select <strong>"Dive to Location"</strong>. Your ship will submerge and emerge at the target region!
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {fastTravelLocations.map((loc, idx) => {
                        const IconComp = loc.icon;
                        return (
                          <div
                            key={idx}
                            className="bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--accent)]/60 p-4 rounded-md transition flex flex-col justify-between h-full"
                          >
                            <div className="flex items-start gap-3 mb-3">
                              <img src={loc.image} alt={loc.tale} className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 object-contain rounded-md" />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-base sm:text-base font-mono font-black uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30">
                                    {loc.region}
                                  </span>
                                  <IconComp className="w-8 h-8 text-[var(--accent)] shrink-0 ml-2" />
                                </div>
  
                                <div className="space-y-0.5">
                                  <div className="text-base sm:text-base font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                                    What Tall Tale?
                                  </div>
                                  <div className="text-base sm:text-base font-mono font-black text-[var(--text-main)] leading-tight">
                                    {loc.tale}
                                  </div>
                                </div>
                              </div>
                            </div>
                            
                            <div className="pt-2 border-t border-[var(--border)]/60 space-y-0.5 mt-auto">
                              <div className="text-base sm:text-base font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                                Where will it take you?
                              </div>
                              <div className="text-base font-mono text-[var(--accent)] font-bold leading-tight">
                                {loc.destination}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTopic === "black_screens" && (
                  <div className="py-8 px-4 text-center space-y-4 bg-[var(--bg-card)] border border-[var(--border)] rounded-md">
                    <div className="w-16 h-16 mx-auto rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/30 text-[var(--accent)] flex items-center justify-center">
                      <Construction className="w-8 h-8 animate-pulse" />
                    </div>

                    <div className="space-y-2 max-w-md mx-auto">
                      <h3 className="text-lg font-mono font-bold uppercase text-[var(--text-main)] flex items-center justify-center gap-2">
                        <Skull className="w-5 h-5 text-[var(--accent)]" />
                        <span>Black Screen Spots</span>
                      </h3>
                      <p className="text-base font-mono text-[var(--accent)] font-bold uppercase tracking-wider">
                        [ Under Construction / TBD ]
                      </p>
                      <p className="text-base text-[var(--text-muted)] leading-relaxed">
                        The Bilge Rats are currently cataloging island black screen stuck spots, ferry respawn delays, and safe unloading locations. Check back in a future update!
                      </p>
                    </div>

                    <button
                      onClick={() => setActiveTopic("directory")}
                      className="px-4 py-2 bg-[var(--bg-dark)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] rounded-md text-base font-mono font-bold text-[var(--accent)] transition cursor-pointer"
                    >
                      ← Back to Info Topics
                    </button>
                  </div>
                )}

                {activeTopic === "sailor_knowledge" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 font-mono text-base">
                      
                      <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-md space-y-2">
                        <div className="font-bold text-[var(--accent)] text-base uppercase flex items-center gap-2">
                          <Info className="w-4 h-4" />
                          <span>Emissary Grade Value</span>
                        </div>
                        <ul className="space-y-1 text-[var(--text-main)] text-base">
                          <li className="flex justify-between py-1 border-b border-[var(--border)]/50">
                            <span>Grade I</span>
                            <span className="font-bold text-[var(--text-muted)]">1.0x (Base)</span>
                          </li>
                          <li className="flex justify-between py-1 border-b border-[var(--border)]/50">
                            <span>Grade II</span>
                            <span className="font-bold text-[var(--accent)]">1.33x (+33%)</span>
                          </li>
                          <li className="flex justify-between py-1 border-b border-[var(--border)]/50">
                            <span>Grade III</span>
                            <span className="font-bold text-[var(--accent)]">1.67x (+67%)</span>
                          </li>
                          <li className="flex justify-between py-1 border-b border-[var(--border)]/50">
                            <span>Grade IV</span>
                            <span className="font-bold text-[var(--accent)]">2.0x (+100%)</span>
                          </li>
                          <li className="flex justify-between py-1">
                            <span>Grade V</span>
                            <span className="font-bold text-[var(--accent)]">2.5x (+150%)</span>
                          </li>
                        </ul>
                      </div>

                      <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-md space-y-2">
                        <div className="font-bold text-[var(--accent)] text-base uppercase flex items-center gap-2">
                          <Sparkles className="w-4 h-4" />
                          <span>Gold Rush Hours</span>
                        </div>
                        <p className="text-[var(--text-muted)] text-base leading-relaxed">
                          Sailing and turning in loot during Gold Rush hours awards <strong>1.5x Gold &amp; Reputation</strong> on all faction sales!
                        </p>
                        <div className="pt-2 border-t border-[var(--border)] text-base space-y-1">
                          <div className="text-[var(--text-main)] font-bold">Daily Windows (UTC):</div>
                          <div className="text-[var(--text-muted)]">• 18:00 – 19:00 UTC</div>
                          <div className="text-[var(--text-muted)]">• 01:00 – 02:00 UTC</div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTopic === "support_reports" && (
                  <div className="space-y-4 font-mono">
                    
                    <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-md space-y-2">
                      <div className="flex items-center gap-2 text-[var(--text-main)] font-mono font-bold text-base uppercase tracking-wider">
                        <ShieldAlert className="w-4 h-4" />
                        <span>Sea of Thieves Official Support Center</span>
                      </div>
                      <p className="text-base text-[var(--text-muted)] leading-relaxed">
                        Need assistance with account issues, game bugs, or reporting player toxicity and cheating? Access official Sea of Thieves tools below.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      
                      <a
                        href="https://support.seaofthieves.com/requests/new"
                        target="_blank"
                        rel="noreferrer"
                        className="group bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--text-muted)] p-4 rounded-md space-y-3 flex flex-col justify-between transition cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-base font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--bg-dark)] text-[var(--text-main)] border border-[var(--border)]">
                              Technical / Bug
                            </span>
                            <LifeBuoy className="w-4 h-4 text-[var(--text-main)]" />
                          </div>
                          <h4 className="text-base font-bold text-[var(--text-main)] transition">Submit Support Ticket</h4>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Submit a ticket directly to Rare Support for crashes, bug reports, account issues, or missing Twitch drops.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/60 flex items-center justify-between text-base font-bold text-[var(--text-muted)] group-hover:text-[var(--text-main)] transition">
                          <span>Open Ticket Form</span>
                          <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                        </div>
                      </a>

                      <a
                        href="https://support.seaofthieves.com/hc/en-gb/articles/360016887200-How-to-report-a-player"
                        target="_blank"
                        rel="noreferrer"
                        className="group bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--text-muted)] p-4 rounded-md space-y-3 flex flex-col justify-between transition cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-base font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--bg-dark)] text-[var(--text-main)] border border-[var(--border)]">
                              Player Conduct
                            </span>
                            <ShieldAlert className="w-4 h-4 text-[var(--text-main)]" />
                          </div>
                          <h4 className="text-base font-bold text-[var(--text-main)] transition">Report Player / Toxicity</h4>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Report players for toxicity, hate speech, harassment, or cheating/hacking. Video proof is required by Rare.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/60 flex items-center justify-between text-base font-bold text-[var(--text-muted)] group-hover:text-[var(--text-main)] transition">
                          <span>Player Report Guide</span>
                          <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                        </div>
                      </a>

                      <a
                        href="https://www.seaofthieves.com/code-of-conduct"
                        target="_blank"
                        rel="noreferrer"
                        className="group bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border border-[var(--border)] hover:border-[var(--text-muted)] p-4 rounded-md space-y-3 flex flex-col justify-between transition cursor-pointer"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-base font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--bg-dark)] text-[var(--text-main)] border border-[var(--border)]">
                              Community Rules
                            </span>
                            <FileText className="w-4 h-4 text-[var(--text-main)]" />
                          </div>
                          <h4 className="text-base font-bold text-[var(--text-main)] transition">Community Code of Conduct</h4>
                          <p className="text-base text-[var(--text-muted)] leading-relaxed">
                            Review official Pirate Code guidelines, fair play standards, and player ban policy details.
                          </p>
                        </div>
                        <div className="pt-2 border-t border-[var(--border)]/60 flex items-center justify-between text-base font-bold text-[var(--text-muted)] group-hover:text-[var(--text-main)] transition">
                          <span>View Pirate Code</span>
                          <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                        </div>
                      </a>

                      <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-md space-y-2 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-base font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--bg-dark)] text-[var(--text-main)] border border-[var(--border)]">
                              Pro Tips
                            </span>
                            <AlertTriangle className="w-4 h-4 text-[var(--text-main)]" />
                          </div>
                          <h4 className="text-base font-bold text-[var(--text-main)]">Evidence Checklist</h4>
                          <ul className="text-base text-[var(--text-muted)] space-y-1">
                            <li>• Record clear video clips (Xbox Game Bar / ShadowPlay)</li>
                            <li>• Ensure offender's Gamertag is clearly visible in clip</li>
                            <li>• Log into your Microsoft Xbox account on support site</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                {activeTopic === "weapon_generator" && (
                  <div className="space-y-4">
                    <WeaponGenerator />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

