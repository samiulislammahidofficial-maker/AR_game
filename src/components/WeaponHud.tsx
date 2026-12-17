import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Heart, RotateCw, Shield, ZoomIn } from 'lucide-react';
import { WEAPON_SPECS } from '../game/combat';
import type { PlayerState, WeaponId } from '../types/game';

interface WeaponHudProps {
  player: PlayerState;
  scoped: boolean;
  reloading: boolean;
  onFire: () => void;
  onReload: () => void;
  onToggleScope: () => void;
  onSelectWeapon: (index: number) => void;
  onUseMedkit: () => void;
}

function WeaponSilhouette({ id, className }: { id: WeaponId; className?: string }) {
  switch (id) {
    case 'pistol':
      return (
        <svg viewBox="0 0 64 28" className={className} fill="currentColor" aria-hidden="true">
          <path d="M12 7h34v6H28l-3 11h-8l2-11h-7V7zm35 1h5v4h-5V8z" />
        </svg>
      );
    case 'akm':
      return (
        <svg viewBox="0 0 88 28" className={className} fill="currentColor" aria-hidden="true">
          <path d="M4 11l14-2h34l6-3h8l1 3h16v3H67l-2 2H54l2 10h-6l-3-10H36l-3 9h-6l2-9H18l-11 6-3-9z" />
        </svg>
      );
    case 'm416':
      return (
        <svg viewBox="0 0 88 28" className={className} fill="currentColor" aria-hidden="true">
          <path d="M4 9h14l4-2h34v-2h8v2h18v4H66l-3 2H52l1 10h-6l-1-10H35l-2 8h-6l2-8H19l-4 5H4V9z" />
        </svg>
      );
    case 'awm':
      return (
        <svg viewBox="0 0 96 28" className={className} fill="currentColor" aria-hidden="true">
          <path d="M3 12l16-3h12V5h18v4h10l32 1v2.5L59 13h-9l-2 8h-6l1-7H30l-5 6h-7l2-5H3v-3z" />
        </svg>
      );
  }
}

export const WeaponHud: React.FC<WeaponHudProps> = ({
  player,
  scoped,
  reloading,
  onFire,
  onReload,
  onToggleScope,
  onSelectWeapon,
  onUseMedkit,
}) => {
  const activeWeapon = player.weapons[player.activeWeaponIndex] ?? player.weapons[0];
  const activeSpec = activeWeapon ? WEAPON_SPECS[activeWeapon.id] : WEAPON_SPECS.pistol;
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
  const canHeal = player.medkits > 0 && player.hp < player.maxHp;
  const canReload =
    !reloading &&
    activeWeapon &&
    activeWeapon.ammoInMag < activeSpec.magSize &&
    activeWeapon.reserveAmmo > 0;

  return (
    <>
      {/* Bottom Center (Desktop) / Bottom Left (Mobile): Vitals, Weapon Card, Quick Swap & Medkit */}
      <div className="pointer-events-auto fixed bottom-2.5 left-2.5 sm:left-1/2 sm:-translate-x-1/2 z-30 flex flex-col items-center gap-1.5 w-[calc(100vw-118px)] max-w-[265px] sm:max-w-none sm:w-[340px]">
        {/* Quick-Swap Weapon Slots + Medkit */}
        <div className="flex items-center justify-center gap-1.5 w-full">
          {player.weapons.map((w, idx) => {
            const spec = WEAPON_SPECS[w.id];
            const isActive = idx === player.activeWeaponIndex;
            return (
              <button
                key={`${w.id}-${idx}`}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectWeapon(idx);
                }}
                aria-label={`Equip ${spec.name}`}
                aria-pressed={isActive}
                className={`min-h-[34px] px-2 py-1 rounded-sm border text-[11px] font-display font-bold tracking-wide uppercase transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  isActive
                    ? 'bg-amber-500/90 text-slate-950 border-amber-300'
                    : 'bg-black/70 text-slate-200 border-white/20 hover:bg-black/85'
                }`}
              >
                <span className="font-mono-num text-[10px] opacity-75">{idx + 1}</span>
                <span>{spec.name.replace('P92 ', '')}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onUseMedkit();
            }}
            disabled={!canHeal}
            aria-label={`Use Medkit (${player.medkits} available)`}
            className={`min-h-[34px] px-2.5 py-1 rounded-sm border text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap ${
              canHeal
                ? 'bg-emerald-600/90 hover:bg-emerald-500 text-white border-emerald-300 cursor-pointer'
                : 'bg-black/60 text-slate-400 border-white/15 cursor-not-allowed'
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            <span className="font-mono-num">MED {player.medkits}</span>
          </button>
        </div>

        {/* Active Weapon Card */}
        <div className="w-full bg-black/75 border border-white/20 rounded-sm px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <WeaponSilhouette
              id={activeSpec.id}
              className="w-14 h-6 text-amber-400 shrink-0 hidden sm:block"
            />
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-bold leading-tight text-white truncate">
                {activeSpec.name}
              </div>
              <div className="font-mono-num text-[10px] text-slate-300 leading-tight">
                {activeSpec.damage} DMG · {activeSpec.role}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0" aria-label={`Ammo ${activeWeapon.ammoInMag} in magazine, ${activeWeapon.reserveAmmo} reserve`}>
            {reloading ? (
              <span className="font-display text-sm font-bold text-amber-400 uppercase tracking-wider">
                Reloading...
              </span>
            ) : (
              <div className="flex items-baseline justify-end gap-1 font-mono-num leading-none">
                <span
                  data-testid="ammo-mag"
                  className={`text-xl sm:text-2xl font-bold ${
                    activeWeapon.ammoInMag === 0 ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {activeWeapon.ammoInMag}
                </span>
                <span className="text-xs text-slate-400">/ {activeWeapon.reserveAmmo}</span>
              </div>
            )}
          </div>
        </div>

        {/* Health & Armor Bars */}
        <div className="w-full bg-black/75 border border-white/15 rounded-sm px-2.5 py-1.5 space-y-1">
          {/* Armor Bar */}
          <div className="flex items-center gap-2">
            <Shield className="w-3 h-3 text-sky-400 shrink-0" aria-hidden="true" />
            <div className="relative flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
              <div
                style={{ width: `${armorPercent}%` }}
                className="h-full bg-sky-400 transition-[width] duration-150"
              />
            </div>
            <span
              data-testid="armor-value"
              className="font-mono-num text-[10px] font-semibold text-sky-300 w-7 text-right"
            >
              {Math.round(player.armor)}
            </span>
          </div>

          {/* Health Bar with trailing ghost damage bar */}
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-[10px] font-bold text-slate-200 w-3 text-center">
              HP
            </span>
            <div className="relative flex-1 h-2.5 bg-slate-800 rounded-xs overflow-hidden">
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
              className={`font-mono-num text-xs font-bold w-7 text-right ${
                lowHp ? 'text-red-400' : 'text-white'
              }`}
            >
              {Math.round(player.hp)}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Right: Ergonomic Fire, Reload, and 2x Scope Controls */}
      <div className="pointer-events-auto fixed bottom-3 right-3 z-30 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          {/* 2x Scope Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleScope();
            }}
            aria-label={scoped ? 'Disable 2x Scope' : 'Enable 2x Scope'}
            aria-pressed={scoped}
            className={`min-w-[48px] min-h-[48px] px-2.5 rounded-full border-2 flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer ${
              scoped
                ? 'bg-amber-500 text-slate-950 border-amber-200'
                : 'bg-black/75 text-white border-white/30 hover:border-white/60'
            }`}
          >
            <ZoomIn className="w-4 h-4" />
            <span className="font-mono-num text-[10px] font-bold leading-none mt-0.5">2X</span>
          </button>

          {/* Reload Button */}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onReload();
            }}
            disabled={!canReload}
            aria-label="Reload weapon"
            className={`min-w-[48px] min-h-[48px] px-2.5 rounded-full border-2 flex flex-col items-center justify-center transition-transform active:scale-95 ${
              canReload
                ? 'bg-black/75 text-white border-white/30 hover:border-amber-400 cursor-pointer'
                : 'bg-black/45 text-slate-500 border-white/15 cursor-not-allowed'
            }`}
          >
            <RotateCw className={`w-4 h-4 ${reloading ? 'animate-spin text-amber-400' : ''}`} />
            <span className="font-mono-num text-[9px] font-bold leading-none mt-0.5">RLD</span>
          </button>
        </div>

        {/* Large Ergonomic Fire Trigger */}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onFire();
          }}
          aria-label="Fire weapon"
          style={{ boxShadow: '0 0 22px rgba(239, 68, 68, 0.45)' }}
          className="w-[74px] h-[74px] sm:w-[82px] sm:h-[82px] rounded-full bg-red-600/90 hover:bg-red-500 active:scale-92 border-4 border-amber-300/90 text-white flex flex-col items-center justify-center transition-transform cursor-pointer"
        >
          <Crosshair className="w-7 h-7" />
          <span className="font-display text-xs font-extrabold tracking-widest uppercase leading-none mt-0.5">
            FIRE
          </span>
        </button>
      </div>
    </>
  );
};
