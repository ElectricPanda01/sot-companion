import { Award, Trophy } from "lucide-react";
import React, { useState, useEffect } from "react";
import { PinnedAchievement } from "../../types";

const AchievementIcon = ({ 
  ach, 
  className = "w-11 h-11", 
  onClick 
}: { 
  ach: PinnedAchievement; 
  className?: string; 
  onClick?: (src: string, name: string) => void; 
}) => {
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!ach.image) {
      setHasError(true);
      return;
    }
    if (ach.image.startsWith("http")) {
      setImgSrc(ach.image);
    } else {
      setImgSrc(`https://cdn.seaofthieves.com/prod/images/reputation/${ach.image}`);
    }
    setHasError(false);
  }, [ach.image]);

  const handleError = () => {
    setHasError(true);
  };

  const isComm = ach.isCommendation !== false;

  if (hasError || !imgSrc) {
    return (
      <div 
        className={`${className} flex items-center justify-center rounded-sm shrink-0 border border-amber-900/40 bg-[var(--bg-dark)]/90 p-1.5 text-warning/70 shadow-sm`}
        title={ach.name}
      >
        {isComm ? <Award className="w-5 h-5 shrink-0" /> : <Trophy className="w-5 h-5 shrink-0" />}
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={ach.name}
      className={`${className} object-cover rounded-sm shrink-0 border border-amber-900/30 p-0.5 bg-[var(--bg-dark)]/80 cursor-pointer hover:scale-105 transition-transform duration-150`}
      referrerPolicy="no-referrer"
      onError={handleError}
      onClick={() => onClick && onClick(imgSrc, ach.name)}
    />
  );
};
export default AchievementIcon;
