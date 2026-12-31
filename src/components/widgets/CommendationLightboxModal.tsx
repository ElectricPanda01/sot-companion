import React, { useEffect, useRef, useState } from "react";
import { useBodyScrollLock, useEscapeKey } from "../../hooks/common";
import { isSingleStep, sotdbLink } from "../../utils/achievements";
import { Award, Check, ExternalLink, Pin, X, Shield, Swords, Sparkles, Coins, Crown, Compass, Flame, Fish, Skull, Loader2, Package, Beer, Video } from "lucide-react";
import { PinnedAchievement, SotdbRewardItem } from "../../types";
import AchievementIcon from "../ui/AchievementIcon";
import { motion, AnimatePresence } from "motion/react";
import { cachedFetch } from "../../utils/cache";
import { decodeHtmlEntities as decodeHtml } from "../../utils/html";

interface CommendationLightboxModalProps {
  item: PinnedAchievement | null;
  isPinned: boolean;
  onClose: () => void;
  onTogglePin: (item: PinnedAchievement) => void;
  onSubCategoryClick?: (subCategory: string) => void;
  // Called when this lookup finds multi-grade data that the card didn't already have — the bulk
  // startup crawl can miss commendations, leaving the card's maxProgress wrong (e.g. "47/1")
  // until the next full sync re-reads the now-populated server cache. Triggering a quiet re-sync
  // here closes that gap immediately instead of leaving the card stale.
  onRewardsDiscovered?: () => void;
}

export const CommendationLightboxModal: React.FC<CommendationLightboxModalProps> = ({
  item,
  isPinned,
  onClose,
  onTogglePin,
  onSubCategoryClick,
  onRewardsDiscovered
}) => {
  const [sotdbPage, setSotdbPage] = useState<string | undefined>(undefined);
  const [sotdbData, setSotdbData] = useState<{
    rewardItems?: SotdbRewardItem[];
    grades?: { name: string; requirement: string }[];
    description?: string;
    loading?: boolean;
  }>({ loading: true });

  useBodyScrollLock(true);
  useEscapeKey(onClose);
  // Ask the dashboard to re-sync at most once per opened commendation (it used to fire on every open).
  const discoveredFor = useRef<string | null>(null);
  const onDiscoveredRef = useRef(onRewardsDiscovered);
  onDiscoveredRef.current = onRewardsDiscovered;

  useEffect(() => {
    if (!item?.name) return;
    // Xbox achievements aren't on sotdb.gg; a same-named commendation's rewards must not be shown for them.
    if (item.isCommendation === false) {
      setSotdbData({ loading: false });
      return;
    }
    let isMounted = true;
    setSotdbData({ loading: true });

    const hadMultiGrade = (item.grades?.length || 0) >= 2;

    cachedFetch<any>(`/api/sotdb/rewards?q=${encodeURIComponent(item.name)}${item.sotdbId ? `&id=${item.sotdbId}` : ""}`, 3600000)
      .then((data) => {
        if (isMounted && data.success && data.data) {
          setSotdbData({
            rewardItems: data.data.rewardItems || [],
            grades: data.data.grades || [],
            description: data.data.description,
            loading: false
          });
          const foundMultiGrade = (data.data.grades?.length || 0) >= 2;
          if (foundMultiGrade && !hadMultiGrade && discoveredFor.current !== item.name) {
            discoveredFor.current = item.name;
            onDiscoveredRef.current?.();
          }
          if (data.data.sotdbUrl) setSotdbPage(data.data.sotdbUrl);
        } else if (isMounted) {
          setSotdbData({ loading: false });
        }
      })
      .catch(() => {
        if (isMounted) setSotdbData({ loading: false });
      });

    return () => {
      isMounted = false;
    };
    // Re-fetch only when a different commendation is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.name]);

  if (!item) return null;

  const displayGrades = sotdbData.grades?.length ? sotdbData.grades : (item.grades || []);

  const currentProgress = item.progress ?? 0;
  const isMultiGrade = displayGrades && displayGrades.length >= 2;
  let maxProgress = item.maxProgress ?? 1;
  if (isMultiGrade) {
    maxProgress = parseInt(String(displayGrades[displayGrades.length - 1].requirement).replace(/,/g, ""));
    if (isNaN(maxProgress) || maxProgress === 0) maxProgress = item.maxProgress ?? 1;
  }
  const isCompleted = currentProgress >= maxProgress;
  const singleStep = isSingleStep(maxProgress, isMultiGrade);
  let progressPercent = Math.min(100, Math.floor((currentProgress / maxProgress) * 100));
  if (isCompleted) progressPercent = 100;
  else if (progressPercent === 100 && currentProgress < maxProgress) progressPercent = 99;
  const isCommendation = item.isCommendation !== false;

  const sotdbUrl = sotdbLink({ name: item.name, url: item.url || sotdbPage });

  const getFactionBadgeInfo = (factionStr?: string) => {
    const s = (factionStr || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (s.includes("goldhoarder")) return { name: "Gold Hoarders", icon: <Coins className="w-4 h-4" />, styles: { borderColor: '#c8a13a', color: '#c8a13a', backgroundColor: 'rgba(200, 161, 58, 0.1)' } };
    if (s.includes("orderofsoul")) return { name: "Order of Souls", icon: <Skull className="w-4 h-4" />, styles: { borderColor: '#8c3df5', color: '#8c3df5', backgroundColor: 'rgba(140, 61, 245, 0.1)' } };
    if (s.includes("merchant")) return { name: "Merchant Alliance", icon: <Compass className="w-4 h-4" />, styles: { borderColor: '#2c83c9', color: '#2c83c9', backgroundColor: 'rgba(44, 131, 201, 0.1)' } };
    if (s.includes("reaper")) return { name: "Reaper's Bones", icon: <Flame className="w-4 h-4" />, styles: { borderColor: '#d93434', color: '#d93434', backgroundColor: 'rgba(217, 52, 52, 0.1)' } };
    if (s.includes("athena")) return { name: "Athena's Fortune", icon: <Crown className="w-4 h-4" />, styles: { borderColor: '#12c96b', color: '#12c96b', backgroundColor: 'rgba(18, 201, 107, 0.1)' } };
    if (s.includes("hunter")) return { name: "The Hunter's Call", icon: <Fish className="w-4 h-4" />, styles: { borderColor: '#16a34a', color: '#16a34a', backgroundColor: 'rgba(22, 163, 74, 0.1)' } };
    if (s.includes("bilge") || s.includes("adventuresatsea")) return { name: "Adventures at Sea", icon: <Beer className="w-4 h-4" />, styles: { borderColor: '#818cf8', color: '#818cf8', backgroundColor: 'rgba(129, 140, 248, 0.1)' } };
    if (s.includes("servant") || s.includes("flame")) return { name: "Servants of the Flame", icon: <Swords className="w-4 h-4" />, styles: { borderColor: '#f97316', color: '#f97316', backgroundColor: 'rgba(249, 115, 22, 0.1)' } };
    if (s.includes("guardian") || s.includes("piratelord")) return { name: "Guardians of Fortune", icon: <Shield className="w-4 h-4" />, styles: { borderColor: '#3b82f6', color: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.1)' } };
    if (s.includes("talltales") || s.includes("talltale")) return { name: "Tall Tales", icon: <Award className="w-4 h-4" />, styles: { borderColor: '#eab308', color: '#eab308', backgroundColor: 'rgba(234, 179, 8, 0.1)' } };
    if (s.includes("creatorcrew")) return { name: "Creator Crew", icon: <Video className="w-4 h-4" />, styles: { borderColor: '#ec4899', color: '#ec4899', backgroundColor: 'rgba(236, 72, 153, 0.1)' } };
    return { name: factionStr ? factionStr.replace(/_/g, " ") : "General", icon: <Award className="w-4 h-4" />, styles: { borderColor: 'var(--border)', color: 'var(--text-muted)', backgroundColor: 'var(--bg-dark)' } };
  };
  const badge = getFactionBadgeInfo(item.faction);

  const combinedRewardItems: SotdbRewardItem[] = [];
  const seenNames = new Set<string>();

  if (item.rewardItems) {
    item.rewardItems.forEach((ri) => {
      if (ri.type?.toLowerCase() === "title") return;
      seenNames.add((ri.name || "").toLowerCase());
      combinedRewardItems.push(ri);
    });
  }

  if (sotdbData.rewardItems) {
    sotdbData.rewardItems.forEach((ri) => {
      if (ri.type?.toLowerCase() === "title") return;
      if (!seenNames.has((ri.name || "").toLowerCase())) {
        seenNames.add((ri.name || "").toLowerCase());
        combinedRewardItems.push(ri);
      }
    });
  }

  const titleReward = [...(item.rewardItems || []), ...(sotdbData.rewardItems || [])].find((ri) => ri.type?.toLowerCase() === "title");
  const unlockedTitle = titleReward ? decodeHtml(titleReward.name) : "";

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.2 }}
          className="relative w-[94%] sm:w-[88%] lg:w-[70%] max-w-2xl max-h-[85vh] flex flex-col bg-[var(--bg-app)] border border-[var(--border-hover)] rounded-md shadow-2xl overflow-hidden font-sans text-[var(--text-main)]"
          onClick={(e) => e.stopPropagation()}
        >
          
          <div
            className="h-1.5 w-full shrink-0"
            style={{ backgroundColor: badge.styles.color }}
          ></div>

          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--accent)] transition cursor-pointer z-10"
            title="Close Lightbox"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
            
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <AchievementIcon
                  ach={item}
                  className="w-16 h-16 rounded-md shadow-lg border border-[var(--border)]"
                />
                {isCompleted && (
                  <div className="absolute -bottom-1 -right-1 bg-emerald-500 text-black p-1 rounded-full shadow-md">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 pr-6 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  
                  <span
                    className="inline-flex items-center gap-1 text-base font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border shrink-0"
                    style={badge.styles}
                  >
                    {badge.icon}
                    <span className="translate-y-[1px]">{badge.name}</span>
                  </span>
                  {item.tallTaleGroup && badge.name === "Tall Tales" && (
                    <span 
                      className="inline-flex items-center text-base font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded border shrink min-w-0 truncate"
                      style={{ borderColor: '#d97706', color: '#d97706', backgroundColor: 'rgba(217, 119, 6, 0.1)' }}
                      title={item.tallTaleGroup}
                    >
                      <span className="translate-y-[1px] truncate inline-block w-full">{item.tallTaleGroup}</span>
                    </span>
                  )}

                  <span className="inline-flex items-center text-base font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-muted)] border border-[var(--border)] shrink-0">
                    {isCommendation ? "Commendation" : "Achievement"}
                  </span>
                </div>

                <h3 className="text-lg font-mono font-bold leading-snug flex flex-wrap gap-1 items-center">
                  {item.tallTaleGroup ? (
                    <>
                      <button 
                        onClick={() => {
                          if (onSubCategoryClick) onSubCategoryClick(`talltale_group:${item.tallTaleGroup}`); else window.dispatchEvent(new CustomEvent("set-ledger-faction", { detail: `talltale_group:${item.tallTaleGroup}` }));
                          onClose();
                        }}
                        className="text-[var(--text-main)] opacity-60 hover:opacity-100 hover:underline text-left cursor-pointer transition-opacity focus:outline-none"
                      >
                        {decodeHtml(item.tallTaleGroup)}
                      </button>
                      {item.subCategory && item.subCategory !== item.tallTaleGroup && (
                        <>
                          <span className="text-[var(--text-main)] opacity-60">/</span>
                          <button 
                            onClick={() => {
                              if (onSubCategoryClick) onSubCategoryClick(`sub_category:${item.subCategory}`); else window.dispatchEvent(new CustomEvent("set-ledger-faction", { detail: `sub_category:${item.subCategory}` }));
                              onClose();
                            }}
                            className="text-[var(--text-main)] opacity-60 hover:opacity-100 hover:underline text-left cursor-pointer transition-opacity focus:outline-none"
                          >
                            {decodeHtml(item.subCategory)}
                          </button>
                        </>
                      )}
                      <span className="text-[var(--text-main)] opacity-60">/</span>
                      <span className="text-[var(--text-main)]">{decodeHtml(item.name)}</span>
                    </>
                  ) : item.subCategory ? (
                    <>
                      <button 
                        onClick={() => {
                          if (onSubCategoryClick) onSubCategoryClick(`sub_category:${item.subCategory}`); else window.dispatchEvent(new CustomEvent("set-ledger-faction", { detail: `sub_category:${item.subCategory}` }));
                          onClose();
                        }}
                        className="text-[var(--text-main)] opacity-60 hover:opacity-100 hover:underline text-left cursor-pointer transition-opacity focus:outline-none"
                      >
                        {decodeHtml(item.subCategory)}
                      </button>
                      <span className="text-[var(--text-main)] opacity-60">/</span>
                      <span className="text-[var(--text-main)]">{decodeHtml(item.name)}</span>
                    </>
                  ) : (
                    <span className="text-[var(--text-main)]">{decodeHtml(item.name)}</span>
                  )}
                </h3>
              </div>
            </div>

            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm p-3.5 text-base text-[var(--text-main)] leading-relaxed">
              {decodeHtml(sotdbData.description || item.description || "No detailed description provided for this commendation.")}
            </div>

            <div className="bg-[var(--bg-card)]/50 border border-[var(--border)] rounded-sm p-3.5 space-y-2 font-mono text-base">
              <div className="flex justify-between items-center">
                <span className="text-[var(--text-muted)] uppercase tracking-wider font-bold">
                  Progress Status
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded ${
                    isCompleted
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      : "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                  }`}
                >
                  {isCompleted ? "COMPLETED" : singleStep ? "NOT COMPLETED" : "IN PROGRESS"}
                </span>
              </div>

              {!singleStep && (
                <div className="flex justify-between items-center text-[var(--text-main)]">
                  <span className="text-base font-bold">
                    {currentProgress.toLocaleString()} / {maxProgress.toLocaleString()}
                  </span>
                  <span className="text-[var(--accent)] font-bold">{progressPercent}%</span>
                </div>
              )}

              <div className="w-full h-2 bg-[var(--bg-dark)] border border-[var(--border)] rounded-full overflow-hidden relative">
                {isMultiGrade && displayGrades.slice(0, -1).map((g: any, i: number) => {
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
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-500 relative z-0"
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>
              
            </div>

            {displayGrades && displayGrades.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-base font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Commendation Grades
                </span>
                <div className="bg-[var(--bg-card)] border border-[var(--border)] p-3 rounded-sm space-y-1.5 font-mono text-base">
                  {displayGrades.map((g: any, idx: number) => {
                    const req = parseInt(String(g.requirement).replace(/,/g, ""));
                    const isGradeCompleted = isCompleted || (!isNaN(req) && currentProgress >= req);
                    const remainingTasks = !isNaN(req) && req > currentProgress ? req - currentProgress : 0;
                    return (
                      <div key={idx} className={`flex justify-between items-center ${isGradeCompleted ? 'opacity-50 line-through text-[var(--text-muted)]' : 'text-[var(--text-main)]'}`}>
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${isGradeCompleted ? '' : 'text-[var(--accent)]'}`}>{g.name}</span>
                          {!isGradeCompleted && remainingTasks > 0 && (
                            <span className="text-sm font-mono text-amber-400 bg-amber-400/10 px-1.5 rounded-sm border border-amber-400/20">
                              {remainingTasks} left
                            </span>
                          )}
                        </div>
                        <span className="text-[var(--text-muted)] font-bold">{g.requirement} total</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-base font-mono font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{isCommendation ? "Cosmetics Unlocked" : "Unlocks"}</span>
                </span>
                {sotdbData.loading && (
                  <span className="text-base font-mono text-[var(--text-muted)] flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin text-[var(--accent)]" />
                    <span>Syncing rewards...</span>
                  </span>
                )}
              </div>

              {unlockedTitle && (
              <div className="bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/35 p-3 rounded-md flex items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-amber-500/20 text-amber-400 rounded-md border border-amber-500/40 shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-base font-mono font-bold uppercase tracking-wider text-amber-400 block">
                      Unlocked Pirate Title
                    </span>
                    <h4 className="text-base font-mono font-bold text-[var(--text-main)] truncate">
                      Title: "{unlockedTitle}"
                    </h4>
                  </div>
                </div>
                <span className={`text-base font-mono font-bold px-2 py-0.5 rounded border uppercase shrink-0 ${
                  isCompleted
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                    : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                }`}>
                  {isCompleted ? "Unlocked" : "Locked"}
                </span>
              </div>
              )}

              {combinedRewardItems.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {combinedRewardItems.map((rw, i) => {
                    const isTitleType = rw.type?.toLowerCase() === "title";
                    return (
                      <a
                        key={i}
                        href={rw.link || sotdbUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`group flex items-center gap-3 bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] border p-2.5 rounded-md transition shadow-sm ${
                          isTitleType ? "border-amber-500/40 hover:border-amber-400" : "border-[var(--border)] hover:border-[var(--accent)]/50"
                        }`}
                      >
                        {rw.image ? (
                          <div className="w-12 h-12 shrink-0 rounded bg-black/40 border border-[var(--border)] p-1 flex items-center justify-center overflow-hidden">
                            <img
                              src={rw.image}
                              alt={decodeHtml(rw.name)}
                              className="max-w-full max-h-full object-contain group-hover:scale-105 transition"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                        ) : (
                          <div className={`w-12 h-12 shrink-0 rounded border flex items-center justify-center ${
                            isTitleType ? "bg-amber-500/15 border-amber-500/30 text-amber-400" : "bg-[var(--accent)]/10 border-[var(--accent)]/30 text-[var(--accent)]"
                          }`}>
                            {isTitleType ? <Crown className="w-6 h-6" /> : <Package className="w-6 h-6" />}
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <span className={`inline-block text-base font-mono font-bold uppercase tracking-wider px-1.5 py-0.2 rounded border ${
                            isTitleType ? "bg-amber-500/15 text-amber-400 border-amber-500/30" : "bg-[var(--accent)]/15 text-[var(--accent)] border-[var(--accent)]/30"
                          }`}>
                            {isTitleType ? "Pirate Title" : rw.type || "Cosmetic"}
                          </span>
                          <h4 className="text-base font-mono font-bold text-[var(--text-main)] truncate group-hover:text-[var(--accent)] transition">
                            {decodeHtml(rw.name)}
                          </h4>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent)] shrink-0 transition" />
                      </a>
                    );
                  })}
                </div>
              ) : !sotdbData.loading && (
                <p className="text-base font-mono text-[var(--text-muted)] bg-[var(--bg-card)] border border-[var(--border)] rounded-sm px-3 py-2">
                  {isCommendation
                    ? "sotdb.gg doesn't list any cosmetics for this commendation."
                    : "This is an Xbox achievement — it awards Gamerscore rather than in-game cosmetics."}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-3">
              {item.isCommendation !== false && (
                <a
                  href={sotdbUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 bg-[var(--accent)] hover:brightness-110 text-[var(--bg-dark)] font-bold font-mono text-base uppercase tracking-wider rounded-sm transition flex items-center gap-2 cursor-pointer shadow-md"
                >
                  <span>View on SoTDB.gg</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {item.isCommendation === false && <div />}

              <button
                onClick={() => onTogglePin(item)}
                className={`px-3.5 py-2 font-mono text-base font-bold uppercase tracking-wider rounded-sm transition flex items-center gap-1.5 cursor-pointer border ${
                  isPinned
                    ? "bg-amber-500/20 text-amber-400 border-amber-500/50 hover:bg-amber-500/30"
                    : "bg-[var(--bg-card)] text-[var(--text-main)] border-[var(--border)] hover:border-[var(--accent)]"
                }`}
              >
                <Pin className={`w-3.5 h-3.5 ${!isPinned ? "rotate-45" : ""}`} />
                <span>{isPinned ? "Pinned" : "Pin to Dashboard"}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
