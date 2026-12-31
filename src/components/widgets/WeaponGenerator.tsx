import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Target, Crosshair, Zap, Sword, Dices, HelpCircle } from 'lucide-react';

const WEAPONS = [
  { id: 'eye-of-reach', name: 'Eye of Reach', icon: <Crosshair className="w-8 h-8 text-cyan-400" />, color: 'border-cyan-500/50' },
  { id: 'flintlock', name: 'Flintlock', icon: <Target className="w-8 h-8 text-amber-500" />, color: 'border-amber-500/50' },
  { id: 'blunderbuss', name: 'Blunderbuss', icon: <Zap className="w-8 h-8 text-red-500" />, color: 'border-red-500/50' },
  { id: 'cutlass', name: 'Cutlass', icon: <Sword className="w-8 h-8 text-blue-400" />, color: 'border-blue-500/50' },
  { id: 'throwing-knives', name: 'Throwing Knives', icon: <Sword className="w-8 h-8 text-emerald-400" />, color: 'border-emerald-500/50' },
  { id: 'double-barrel-pistol', name: 'Double-Barrel Pistol', icon: <Target className="w-8 h-8 text-purple-400" />, color: 'border-purple-500/50' },
  { id: 'blowpipe', name: 'Blowpipe', icon: <Zap className="w-8 h-8 text-lime-400" />, color: 'border-lime-500/50' },
  { id: 'grapple-gun', name: 'Grapple Gun', icon: <Crosshair className="w-8 h-8 text-indigo-400" />, color: 'border-indigo-500/50' },
];

export const WeaponGenerator: React.FC = () => {
  const [isSpinning, setIsSpinning] = useState(false);
  const [selectedWeapons, setSelectedWeapons] = useState<[typeof WEAPONS[0], typeof WEAPONS[0]] | null>(null);
  
  const [tempWeapon1, setTempWeapon1] = useState<typeof WEAPONS[0] | null>(null);
  const [tempWeapon2, setTempWeapon2] = useState<typeof WEAPONS[0] | null>(null);

  const spinRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (spinRef.current) clearInterval(spinRef.current);
  }, []);

  const generateWeapons = () => {
    if (isSpinning) return;
    setIsSpinning(true);
    setSelectedWeapons(null);

    // Unbiased pick of two different weapons (sort-with-random is not a fair shuffle).
    const first = Math.floor(Math.random() * WEAPONS.length);
    let second = Math.floor(Math.random() * (WEAPONS.length - 1));
    if (second >= first) second++;
    const picked: [typeof WEAPONS[0], typeof WEAPONS[0]] = [WEAPONS[first], WEAPONS[second]];
    
    let cycles = 0;
    const maxCycles = 15; 
    const intervalTime = 120; 
    
    if (spinRef.current) clearInterval(spinRef.current);
    const intervalId = setInterval(() => {
      setTempWeapon1(WEAPONS[Math.floor(Math.random() * WEAPONS.length)]);
      setTempWeapon2(WEAPONS[Math.floor(Math.random() * WEAPONS.length)]);
      cycles++;
      
      if (cycles >= maxCycles) {
        clearInterval(intervalId);
        spinRef.current = null;
        setSelectedWeapons(picked);
        setIsSpinning(false);
      }
    }, intervalTime);
    spinRef.current = intervalId;
  };

  const renderWeaponSlot = (weapon: typeof WEAPONS[0] | null, isFinal: boolean) => {
    if (!weapon && !isFinal) {
      return (
        <div className="absolute inset-0 bg-[var(--bg-dark)] flex flex-col items-center justify-center border-2 border-[var(--border)]">
          <HelpCircle className="w-10 h-10 text-[var(--text-muted)] opacity-50" />
        </div>
      );
    }
    
    if (!weapon) return null;

    return (
      <motion.div 
        key={weapon.id + (isFinal ? '-final' : '-temp')}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.1 }}
        transition={{ duration: isFinal ? 0.5 : 0.1 }}
        className={`absolute inset-0 bg-[var(--bg-dark)] flex flex-col items-center justify-center border-2 ${isFinal ? weapon.color : 'border-[var(--border)]'}`}
      >
        <motion.div 
           initial={isFinal ? { scale: 0, rotate: -45 } : false}
           animate={isFinal ? { scale: 1, rotate: 0 } : false}
           transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.1 }}
        >
          {weapon.icon}
        </motion.div>
        <span className="text-xs md:text-sm font-mono mt-3 text-center px-2 text-[var(--text-main)] font-bold">{weapon.name}</span>
      </motion.div>
    );
  };

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border)] p-6 rounded-sm shadow-lg flex flex-col items-center">
      <div className="flex items-center gap-2 mb-6 text-[var(--accent)] font-bold text-xl uppercase tracking-widest font-mono">
        <Dices className="w-6 h-6" />
        Random Weapon Set
      </div>
      
      <div className="flex gap-4 md:gap-8 mb-8 w-full justify-center">
        {}
        <div className="relative w-32 h-32 md:w-40 md:h-40 bg-[var(--bg-dark)] border-2 border-[var(--border-hover)] rounded-sm overflow-hidden flex items-center justify-center shadow-inner">
          <AnimatePresence mode="popLayout">
            {renderWeaponSlot(selectedWeapons ? selectedWeapons[0] : tempWeapon1, !!selectedWeapons)}
          </AnimatePresence>
        </div>

        {}
        <div className="relative w-32 h-32 md:w-40 md:h-40 bg-[var(--bg-dark)] border-2 border-[var(--border-hover)] rounded-sm overflow-hidden flex items-center justify-center shadow-inner">
          <AnimatePresence mode="popLayout">
            {renderWeaponSlot(selectedWeapons ? selectedWeapons[1] : tempWeapon2, !!selectedWeapons)}
          </AnimatePresence>
        </div>
      </div>

      <button
        onClick={generateWeapons}
        disabled={isSpinning}
        className="min-w-[48px] min-h-[48px] px-8 py-3 bg-[var(--accent)] text-[#000] font-bold font-mono uppercase tracking-widest text-lg rounded-sm hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none shadow-[0_0_15px_rgba(212,175,55,0.3)] hover:shadow-[0_0_25px_rgba(212,175,55,0.5)]"
      >
        {isSpinning ? 'Rolling...' : 'Roll Loadout'}
      </button>
    </div>
  );
};
