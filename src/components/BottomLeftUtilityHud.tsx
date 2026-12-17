import React from 'react';
import { Backpack, Cloud, Cross, Shield, X } from 'lucide-react';
import { getBackpackSummary } from '../game/combat';
import type { KillFeedEntry, PlayerState } from '../types/game';

interface BottomLeftUtilityHudProps {
  player: PlayerState;
  killFeed: KillFeedEntry[];
  backpackOpen: boolean;
  onToggleBackpack: () => void;
  onUseMedkit: () => void;
  onThrowSmoke: () => void;
  onApplyArmorPlate: () => void;
}

export const BottomLeftUtilityHud: React.FC<BottomLeftUtilityHudProps> = ({
  player,
  killFeed,
  backpackOpen,
  onToggleBackpack,
  onUseMedkit,
  onThrowSmoke,
  onApplyArmorPlate,
}) => {
  const pack = getBackpackSummary(player);
  const canHeal = player.medkits > 0 && player.hp < player.maxHp;
  const canThrowSmoke = player.smokeGrenades > 0;
  const canApplyPlate = player.armorPlates > 0 && player.armor < player.maxArmor;

  return (
    <div
      data-testid="bottom-left-hud"
      className="pointer-events-none fixed bottom-[72px] sm:bottom-2.5 left-2.5 z-30 flex flex-col items-start gap-1.5 max-w-[205px] sm:max-w-[276px]"
    >
      {/* Interactive Backpack Inventory Drawer (closed by default) */}
      {backpackOpen && (
        <div
          role="dialog"
          aria-label="Backpack Inventory"
          data-testid="backpack-drawer"
          className="pointer-events-auto mb-0.5 w-[248px] sm:w-[272px] bg-[#101419]/95 border border-white/20 rounded-md p-3 shadow-2xl space-y-2.5"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center gap-1.5">
              <Backpack className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
                Backpack Inventory
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleBackpack();
              }}
              aria-label="Close Backpack Inventory"
              className="w-7 h-7 rounded bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Weight Capacity Meter */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono-num">
              <span className="text-slate-400">Weight Capacity</span>
              <span className="font-bold text-amber-300" data-testid="backpack-capacity-detail">
                {pack.capacityPercent}% ({pack.usedWeight}/{pack.maxWeight})
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-xs overflow-hidden">
              <div
                style={{ width: `${pack.capacityPercent}%` }}
                className={`h-full transition-[width] duration-200 ${
                  pack.capacityPercent >= 90 ? 'bg-red-400' : 'bg-amber-400'
                }`}
              />
            </div>
          </div>

          {/* Resources Grid */}
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-white/5">
              <span className="text-slate-300">5.56mm Ammo</span>
              <span className="font-mono-num font-bold text-white">{pack.ammo556}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-white/5">
              <span className="text-slate-300">9mm Ammo</span>
              <span className="font-mono-num font-bold text-white">{pack.ammo9mm}</span>
            </div>
            {pack.ammo762 > 0 && (
              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-slate-300">7.62mm Ammo</span>
                <span className="font-mono-num font-bold text-white">{pack.ammo762}</span>
              </div>
            )}
            {pack.ammo300 > 0 && (
              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-slate-300">.300 Magnum</span>
                <span className="font-mono-num font-bold text-amber-300">{pack.ammo300}</span>
              </div>
            )}

            <div className="flex items-center justify-between py-1 border-b border-white/5">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Cross className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                Medkits
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num font-bold text-white">x{pack.medkits}</span>
                {canHeal && (
                  <button
                    type="button"
                    onClick={onUseMedkit}
                    className="px-2 py-0.5 rounded-xs bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold uppercase text-white cursor-pointer"
                  >
                    Use
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-white/5">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                Smoke Grenades
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num font-bold text-white">x{pack.smokeGrenades}</span>
                {canThrowSmoke && (
                  <button
                    type="button"
                    onClick={onThrowSmoke}
                    className="px-2 py-0.5 rounded-xs bg-slate-700 hover:bg-slate-600 text-[10px] font-bold uppercase text-white cursor-pointer"
                  >
                    Throw
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between py-1">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                Armor Plates
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num font-bold text-white">x{pack.armorPlates}</span>
                {canApplyPlate && (
                  <button
                    type="button"
                    onClick={onApplyArmorPlate}
                    aria-label="Apply Armor Plate"
                    className="px-2 py-0.5 rounded-xs bg-cyan-600 hover:bg-cyan-500 text-[10px] font-bold uppercase text-white cursor-pointer"
                  >
                    Apply
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Vertical Utility Column (Backpack, Medkit, Smoke Grenade) */}
      <div className="pointer-events-auto flex flex-col items-start gap-1">
        {/* 1. Backpack Button */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleBackpack();
          }}
          aria-label={`Toggle Backpack Inventory (${pack.capacityPercent}% full)`}
          aria-expanded={backpackOpen}
          data-testid="backpack-button"
          className={`min-h-[34px] min-w-[74px] px-2.5 py-1 rounded-sm border text-[11px] font-mono-num font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            backpackOpen
              ? 'bg-amber-500 text-slate-950 border-amber-300'
              : 'bg-black/75 text-slate-100 border-white/20 hover:bg-black/90 hover:border-amber-400/60'
          }`}
        >
          <Backpack className={`w-3.5 h-3.5 shrink-0 ${backpackOpen ? 'text-slate-950' : 'text-amber-400'}`} />
          <span>{pack.capacityPercent}%</span>
        </button>

        {/* 2. Medkit Button */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onUseMedkit();
          }}
          disabled={!canHeal}
          aria-label={`Use Medkit (${player.medkits} available)`}
          data-testid="medkit-button"
          className={`min-h-[34px] min-w-[74px] px-2.5 py-1 rounded-sm border text-[11px] font-mono-num font-bold flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
            canHeal
              ? 'bg-emerald-600/90 hover:bg-emerald-500 text-white border-emerald-300 cursor-pointer'
              : 'bg-black/70 text-slate-300 border-white/15 cursor-not-allowed opacity-75'
          }`}
        >
          <Cross className={`w-3.5 h-3.5 shrink-0 ${canHeal ? 'text-white' : 'text-emerald-400'}`} />
          <span>x{player.medkits}</span>
        </button>

        {/* 3. Smoke Grenade Button */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onThrowSmoke();
          }}
          disabled={!canThrowSmoke}
          aria-label={`Throw Smoke Grenade (${player.smokeGrenades} available)`}
          data-testid="smoke-button"
          className={`min-h-[34px] min-w-[74px] px-2.5 py-1 rounded-sm border text-[11px] font-mono-num font-bold flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
            canThrowSmoke
              ? 'bg-black/75 hover:bg-slate-800/90 text-slate-100 border-white/25 hover:border-slate-300 cursor-pointer'
              : 'bg-black/60 text-slate-500 border-white/15 cursor-not-allowed opacity-65'
          }`}
        >
          <Cloud className="w-3.5 h-3.5 shrink-0 text-slate-300" />
          <span>x{player.smokeGrenades}</span>
        </button>
      </div>

      {/* Live Kill Feed / Combat Log directly underneath utility buttons */}
      {killFeed.length > 0 && (
        <div
          aria-live="polite"
          data-testid="kill-feed"
          className="flex flex-col gap-1 w-full"
        >
          {killFeed.slice(0, 4).map((entry) => (
            <div
              key={entry.id}
              className={`px-2 py-1 rounded-xs bg-black/70 border-l-2 text-[11px] leading-snug hud-text-shadow truncate ${
                entry.kind === 'elimination'
                  ? 'border-amber-400 text-amber-200 font-semibold'
                  : entry.kind === 'hit'
                    ? 'border-red-500 text-red-200'
                    : entry.kind === 'zone'
                      ? 'border-sky-400 text-sky-200'
                      : entry.kind === 'loot'
                        ? 'border-emerald-400 text-emerald-200'
                        : 'border-slate-400 text-slate-200'
              }`}
            >
              {entry.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
