import React from 'react';
import { Crosshair, Heart, Package, Shield } from 'lucide-react';
import type { LootCategory, LootRarity, ProjectedLoot } from '../types/game';

interface ArLootOverlayProps {
  projectedLoot: ProjectedLoot[];
  onPickUp: (lootId: string) => void;
}

const RARITY_STYLES: Record<
  LootRarity,
  { border: string; accent: string; bg: string; glow: string; label: string }
> = {
  common: {
    border: 'border-slate-300/70',
    accent: 'text-slate-100',
    bg: 'bg-slate-900/80',
    glow: '0 0 14px rgba(148, 163, 184, 0.45)',
    label: 'COMMON',
  },
  rare: {
    border: 'border-sky-400/85',
    accent: 'text-sky-300',
    bg: 'bg-slate-950/82',
    glow: '0 0 18px rgba(56, 189, 248, 0.55)',
    label: 'RARE',
  },
  epic: {
    border: 'border-violet-400/85',
    accent: 'text-violet-300',
    bg: 'bg-slate-950/82',
    glow: '0 0 20px rgba(167, 139, 250, 0.6)',
    label: 'EPIC',
  },
  legendary: {
    border: 'border-amber-400/95',
    accent: 'text-amber-300',
    bg: 'bg-slate-950/85',
    glow: '0 0 24px rgba(245, 158, 11, 0.72)',
    label: 'AIRDROP',
  },
};

function LootIcon({ category, className }: { category: LootCategory; className?: string }) {
  switch (category) {
    case 'weapon':
      return <Crosshair className={className} />;
    case 'armor':
      return <Shield className={className} />;
    case 'medkit':
      return <Heart className={className} />;
    case 'ammo':
      return <Package className={className} />;
  }
}

export const ArLootOverlay: React.FC<ArLootOverlayProps> = ({
  projectedLoot,
  onPickUp,
}) => {
  const visibleMarkers = projectedLoot.filter((p) => p.visibleInFov);
  const nearestPickable = projectedLoot
    .filter((p) => p.canPickUp)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)[0];

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
        {/* Compass-projected floating holographic AR loot markers (+/- 30 deg FOV) */}
        {visibleMarkers.map((entry) => {
          const style = RARITY_STYLES[entry.item.rarity];
          return (
            <div
              key={entry.item.id}
              data-testid={`ar-loot-${entry.item.id}`}
              style={{
                left: `${entry.screenXPercent}%`,
                top: `${entry.screenYPercent}%`,
              }}
              className="absolute animate-holo-float"
            >
              <div
                style={{
                  transform: `scale(${entry.scale})`,
                  boxShadow: style.glow,
                }}
                className={`flex flex-col items-center px-2.5 py-1.5 rounded border ${style.border} ${style.bg} transition-transform duration-150`}
              >
                <div className={`flex items-center gap-1.5 ${style.accent}`}>
                  <LootIcon category={entry.item.category} className="w-4 h-4 shrink-0" />
                  <span className="font-display text-sm font-bold tracking-wide whitespace-nowrap">
                    {entry.item.name}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-mono-num text-slate-200">
                  <span className={style.accent}>{style.label}</span>
                  <span aria-hidden="true" className="text-white/30">
                    ·
                  </span>
                  <span className="font-bold text-white">
                    {Math.max(1, Math.round(entry.distanceMeters))}m
                  </span>
                </div>
              </div>
              {/* Vertical hologram tether stem */}
              <div
                aria-hidden="true"
                className="mx-auto w-px h-7 bg-gradient-to-b from-amber-300/70 to-transparent"
              />
            </div>
          );
        })}
      </div>

      {/* Automatic Glowing Pickup Prompt when within 6 meters (top stacking layer above HUD) */}
      {nearestPickable && (
        <div className="pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2 z-40">
          <button
            type="button"
            onClick={() => onPickUp(nearestPickable.item.id)}
            style={{ boxShadow: '0 0 24px rgba(245, 158, 11, 0.65)' }}
            className="min-h-[46px] px-5 py-2.5 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-display text-base font-extrabold tracking-wide uppercase rounded border-2 border-amber-200 flex items-center gap-2 transition-transform cursor-pointer whitespace-nowrap"
          >
            <LootIcon category={nearestPickable.item.category} className="w-4 h-4" />
            <span>
              PICK UP {nearestPickable.item.name} ({nearestPickable.distanceMeters.toFixed(1)}m)
            </span>
          </button>
        </div>
      )}
    </>
  );
};
