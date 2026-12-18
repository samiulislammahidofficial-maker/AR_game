import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Heart, Lock, RotateCw, Shield, ZoomIn } from 'lucide-react';
import { WEAPON_SPECS } from '../game/combat';
import type { PlayerState } from '../types/game';

interface WeaponHudProps {
  player: PlayerState;
  scoped: boolean;
  reloading: boolean;
  weaponsLocked?: boolean;
  onFire: () => void;
  onReload: () => void;
  onToggleScope: () => void;
}

export const WeaponHud: React.FC<WeaponHudProps> = ({
  player,
  scoped,
  reloading,
  weaponsLocked = false,
  onFire,
  onReload,
  onToggleScope,
}) => {
  const activeWeapon = player.weapons[player.activeWeaponIndex] ?? player.weapons[0];
  const activeSpec = activeWeapon ? WEAPON_SPECS[activeWeapon.id] : WEAPON_SPECS.m416;
  const hpPercent = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
  const armorPercent = Math.max(0, Math.min(100, (player.armor / player.maxArmor) * 100));

  // Delayed trailing damage bar for tactile health feedback
  const [trailHp, setTrailHp] = useState(hpPercent);
  const trailTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (hpPercent >= trailHp) {
      setTrailHp(hpPercent);
      return;
    }
    if (trailTimeoutRef.current) window.clearTimeout(trailTimeoutRef.current);
    trailTimeoutRef.current = window.setTimeout(() => {
      setTrailHp(hpPercent);
    }, 320);
    return () => {
      if (trailTimeoutRef.current) window.clearTimeout(trailTimeoutRef.current);
    };
  }, [hpPercent, trailHp]);

  const lowHp = player.hp <= 30;
  const canReload =
    !reloading &&
    Boolean(activeWeapon) &&
    activeWeapon.ammoInMag < activeSpec.magSize &&
    activeWeapon.reserveAmmo > 0;

  return (
    <>
      {/* Bottom-Center: Ultra-Compact Shield (Armor) & HP Bars ONLY */}
      <div
        data-testid="vitals-hud"
        className="pointer-events-auto fixed bottom-2.5 left-1/2 -translate-x-1/2 z-30 w-52 px-2.5 py-1.5 bg-black/75 border border-white/15 rounded-sm space-y-1.5"
      >
        {/* Top Bar: Shield (Armor) */}
        <div className="flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
          <div className="relative flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
            <div
              style={{ width: `${armorPercent}%` }}
              className="h-full bg-cyan-400 transition-[width] duration-150"
            />
          </div>
          <span
            data-testid="armor-value"
            className="font-mono-num text-[11px] font-bold text-cyan-300 w-7 text-right leading-none"
          >
            {Math.round(player.armor)}
          </span>
        </div>

        {/* Bottom Bar: HP */}
        <div className="flex items-center gap-2">
          <Heart
            className={`w-3.5 h-3.5 shrink-0 ${lowHp ? 'text-red-400' : 'text-emerald-400'}`}
            aria-hidden="true"
          />
          <div className="relative flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
            <div
              style={{ width: `${trailHp}%` }}
              className="absolute inset-y-0 left-0 bg-red-400/80 transition-[width] duration-300"
            />
            <div
              style={{ width: `${hpPercent}%` }}
              className={`relative h-full transition-[width] duration-150 ${
                lowHp ? 'bg-red-500' : 'bg-emerald-400'
              }`}
            />
          </div>
          <span
            data-testid="hp-value"
            className={`font-mono-num text-[11px] font-bold w-7 text-right leading-none ${
              lowHp ? 'text-red-400' : 'text-white'
            }`}
          >
            {Math.round(player.hp)}
          </span>
        </div>
      </div>

      {/* Bottom-Right: Single Vertical Action Column (RLD -> 2X -> FIRE) */}
      <div
        data-testid="action-column"
        className="pointer-events-auto fixed bottom-3 right-3 z-30 flex flex-col items-center gap-2"
      >
        {/* 1. Top: Circular Reload Button (RLD) */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onReload();
          }}
          disabled={!canReload}
          aria-label="Reload weapon"
          className={`w-12 h-12 rounded-full border-2 flex flex-col items-center justify-center transition-transform active:scale-95 ${
            canReload
              ? 'bg-black/75 text-white border-white/30 hover:border-amber-400 cursor-pointer'
              : 'bg-black/45 text-slate-500 border-white/15 cursor-not-allowed'
          }`}
        >
          <RotateCw className={`w-4 h-4 ${reloading ? 'animate-spin text-amber-400' : ''}`} />
          <span className="font-mono-num text-[9px] font-bold leading-none mt-0.5">RLD</span>
        </button>

        {/* 2. Middle: Circular Scope/Zoom Button (2X) */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleScope();
          }}
          aria-label={scoped ? 'Disable 2x Scope' : 'Enable 2x Scope'}
          aria-pressed={scoped}
          className={`w-12 h-12 rounded-full border-2 flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer ${
            scoped
              ? 'bg-amber-500 text-slate-950 border-amber-200'
              : 'bg-black/75 text-white border-white/30 hover:border-white/60'
          }`}
        >
          <ZoomIn className="w-4 h-4" />
          <span className="font-mono-num text-[10px] font-bold leading-none mt-0.5">2X</span>
        </button>

        {/* 3. Bottom: Large Red Circular Fire Button (Dimmed + LOCKED during 20s Prep Phase) */}
        <button
          type="button"
          tabIndex={-1}
          disabled={weaponsLocked}
          data-testid="fire-button"
          data-locked={weaponsLocked ? 'true' : 'false'}
          onClick={(e) => {
            e.currentTarget.blur();
            if (!weaponsLocked) onFire();
          }}
          aria-label={weaponsLocked ? 'Weapons locked during preparation phase' : 'Fire weapon'}
          style={
            weaponsLocked
              ? undefined
              : { boxShadow: '0 0 22px rgba(239, 68, 68, 0.45)' }
          }
          className={`w-[74px] h-[74px] sm:w-[82px] sm:h-[82px] rounded-full border-4 flex flex-col items-center justify-center transition-all ${
            weaponsLocked
              ? 'bg-slate-900/80 border-amber-400/55 text-amber-200/85 opacity-75 cursor-not-allowed'
              : 'bg-red-600/90 hover:bg-red-500 active:scale-92 border-amber-300/90 text-white cursor-pointer'
          }`}
        >
          {weaponsLocked ? (
            <>
              <Lock className="w-6 h-6 text-amber-300" aria-hidden="true" />
              <span className="font-display text-[11px] font-extrabold tracking-widest uppercase leading-none mt-1 text-amber-300">
                LOCKED
              </span>
            </>
          ) : (
            <>
              <Crosshair className="w-7 h-7" aria-hidden="true" />
              <span className="font-display text-xs font-extrabold tracking-widest uppercase leading-none mt-0.5">
                FIRE
              </span>
            </>
          )}
        </button>
      </div>
    </>
  );
};
