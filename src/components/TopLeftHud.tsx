import React from 'react';
import { HeartPulse, Settings, UserCheck, Volume2, VolumeX } from 'lucide-react';
import { WEAPON_SPECS } from '../game/combat';
import type { PlayerState, WeaponId } from '../types/game';

export interface TeammateHudStatus {
  name: string;
  hp: number;
  distanceMeters: number;
  isAlive: boolean;
  knockedDown: boolean;
  bleedOutSecondsLeft: number;
}

interface TopLeftHudProps {
  player: PlayerState;
  muted: boolean;
  reloading: boolean;
  activeRoomCode: string | null;
  teammateStatus?: TeammateHudStatus | null;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onSelectWeapon: (index: number) => void;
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

export const TopLeftHud: React.FC<TopLeftHudProps> = ({
  player,
  muted,
  reloading,
  activeRoomCode,
  teammateStatus = null,
  onOpenSettings,
  onToggleMute,
  onSelectWeapon,
}) => {
  const activeWeapon = player.weapons[player.activeWeaponIndex] ?? player.weapons[0];
  const activeSpec = activeWeapon ? WEAPON_SPECS[activeWeapon.id] : WEAPON_SPECS.m416;

  return (
    <div
      data-testid="top-left-hud"
      className="pointer-events-none fixed top-[74px] sm:top-2.5 left-2 sm:left-2.5 z-30 flex flex-col items-start gap-1.5 w-[228px] sm:w-[288px]"
    >
      {/* Row 1: Settings + Audio/Mute ONLY */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenSettings();
          }}
          aria-label="Open settings and pause menu"
          className="min-w-[40px] min-h-[40px] bg-black/75 hover:bg-black/90 text-white border border-white/25 rounded-sm flex items-center justify-center transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="min-w-[40px] min-h-[40px] bg-black/75 hover:bg-black/90 text-white border border-white/25 rounded-sm flex items-center justify-center transition-colors cursor-pointer"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-red-400" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>

        {activeRoomCode && (
          <div className="px-2 py-1.5 bg-black/75 border border-amber-400/50 rounded-sm font-mono-num text-[11px] font-bold text-amber-300">
            {activeRoomCode}
          </div>
        )}
      </div>

      {/* Row 2: Weapon-Switch Pills Side-by-Side ([1 M416] [2 PISTOL]) */}
      <div className="pointer-events-auto flex items-center flex-wrap gap-1.5 w-full">
        {player.weapons.map((w, idx) => {
          const spec = WEAPON_SPECS[w.id];
          const isActive = idx === player.activeWeaponIndex;
          const shortLabel = spec.name.replace('P92 ', '');
          return (
            <button
              key={`${w.id}-${idx}`}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectWeapon(idx);
              }}
              aria-label={`Equip ${spec.name}`}
              aria-pressed={isActive}
              data-testid={`weapon-slot-${idx + 1}`}
              className={`min-h-[32px] px-2.5 py-1 rounded-sm border text-[11px] font-display font-bold tracking-wide uppercase transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                isActive
                  ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-sm'
                  : 'bg-black/75 text-slate-200 border-white/20 hover:bg-black/90 hover:border-white/35'
              }`}
            >
              <span className="font-mono-num text-[10px] opacity-80">{idx + 1}</span>
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Row 3: Compact Active Weapon Card */}
      {activeWeapon && (
        <div
          data-testid="active-weapon-card"
          className="pointer-events-auto w-full bg-black/75 border border-white/20 rounded-sm px-2.5 py-1.5 flex items-center justify-between gap-2.5 overflow-hidden"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <WeaponSilhouette
              id={activeSpec.id}
              className="w-8 sm:w-10 h-4 sm:h-5 text-amber-400 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="font-display text-sm sm:text-base font-bold leading-tight text-white truncate">
                {activeSpec.name}
              </div>
              <div className="font-mono-num text-[10px] text-slate-300 leading-tight truncate">
                {activeSpec.damage} DMG • {activeSpec.role}
              </div>
            </div>
          </div>

          <div
            className="text-right shrink-0 pl-1"
            aria-label={`Ammo ${activeWeapon.ammoInMag} in magazine, ${activeWeapon.reserveAmmo} reserve`}
          >
            {reloading ? (
              <span className="font-display text-xs font-bold text-amber-400 uppercase tracking-wider whitespace-nowrap">
                Reloading...
              </span>
            ) : (
              <div className="flex items-baseline justify-end gap-0.5 font-mono-num leading-none whitespace-nowrap">
                <span
                  data-testid="ammo-mag"
                  className={`text-lg sm:text-xl font-bold ${
                    activeWeapon.ammoInMag === 0 ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {activeWeapon.ammoInMag}
                </span>
                <span className="text-[11px] text-slate-400">
                  / {activeWeapon.reserveAmmo}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Row 4 (2v2 Only): Tiny Teammate Status Pill tucked neatly below Active Weapon Card */}
      {teammateStatus && (
        <div
          data-testid="teammate-status-pill"
          className={`w-full bg-black/75 border rounded-sm px-2.5 py-1.5 border-l-2 ${
            !teammateStatus.isAlive
              ? 'border-white/15 border-l-slate-500 opacity-75'
              : teammateStatus.knockedDown
                ? 'border-red-500/50 border-l-red-400'
                : 'border-white/15 border-l-cyan-400'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] leading-tight">
            <span className="flex items-center gap-1.5 min-w-0 font-semibold text-white">
              {teammateStatus.knockedDown ? (
                <HeartPulse className="w-3.5 h-3.5 text-red-400 shrink-0 animate-pulse" />
              ) : (
                <UserCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              )}
              <span className="truncate">{teammateStatus.name}</span>
            </span>

            <span className="font-mono-num text-[10px] shrink-0 text-cyan-300">
              {!teammateStatus.isAlive
                ? 'OUT'
                : teammateStatus.knockedDown
                  ? `DOWN ${teammateStatus.bleedOutSecondsLeft}s`
                  : `${Math.round(teammateStatus.distanceMeters)}m`}
            </span>
          </div>

          <div className="mt-1 h-1 w-full bg-white/15 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                !teammateStatus.isAlive
                  ? 'bg-slate-600'
                  : teammateStatus.knockedDown
                    ? 'bg-red-500'
                    : 'bg-cyan-400'
              }`}
              style={{
                width: `${Math.max(
                  0,
                  Math.min(
                    100,
                    teammateStatus.knockedDown
                      ? (teammateStatus.bleedOutSecondsLeft / 30) * 100
                      : teammateStatus.hp,
                  ),
                )}%`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
