import React from 'react';
import { calculateBearingDegrees, haversineDistanceMeters, shortestAngleDelta } from '../game/geo';
import type { Coordinates, RemotePlayer, SimulatedTarget } from '../types/game';

interface SimulatorBackdropProps {
  headingDeg: number;
  scoped: boolean;
  playerCoords: Coordinates;
  remotePlayers: RemotePlayer[];
  selfUid: string | null;
  simulatedTargets: SimulatedTarget[];
  isMultiplayer: boolean;
  showDebugBoxes: boolean;
}

export const SimulatorBackdrop: React.FC<SimulatorBackdropProps> = ({
  headingDeg,
  scoped,
  playerCoords,
  remotePlayers,
  selfUid,
  simulatedTargets,
  isMultiplayer,
  showDebugBoxes,
}) => {
  // Subtle parallax grid offset driven by compass heading
  const gridShiftX = -((headingDeg % 360) * 6);

  // Project either real synced multiplayer opponents OR local simulator targets onto the horizon
  const targetsToRender = isMultiplayer
    ? remotePlayers
        .filter((p) => p.uid !== selfUid && p.isAlive)
        .map((p) => {
          const dist = haversineDistanceMeters(playerCoords, { lat: p.lat, lng: p.lng });
          const bearing = calculateBearingDegrees(playerCoords, { lat: p.lat, lng: p.lng });
          return {
            id: p.uid,
            name: p.name,
            distanceMeters: dist,
            deltaDeg: shortestAngleDelta(headingDeg, bearing),
            hp: p.hp,
            maxHp: 100,
          };
        })
    : simulatedTargets
        .filter((t) => !t.eliminated)
        .map((t) => ({
          id: t.id,
          name: t.name,
          distanceMeters: t.distanceMeters,
          deltaDeg: shortestAngleDelta(headingDeg, t.bearingDeg),
          hp: t.hp,
          maxHp: t.maxHp,
        }));

  const visibleTargets = targetsToRender.filter(
    (t) => Math.abs(t.deltaDeg) <= 32 && t.distanceMeters <= 55,
  );

  return (
    <div
      data-testid="simulator-backdrop"
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden bg-[#0A0F14]"
      style={{
        transform: scoped ? 'scale(2)' : 'scale(1)',
        transformOrigin: 'center center',
        transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Atmospheric dusk horizon sky & terrain */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, #0D1620 0%, #172531 44%, #1C2721 50%, #101614 100%)',
        }}
      />

      {/* Parallax distant ridgeline & tactical grid */}
      <div
        className="absolute inset-x-0 top-[44%] h-px bg-amber-400/20"
      />
      <div
        className="absolute inset-x-0 top-[44%] bottom-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.2) 1px, transparent 1px)',
          backgroundSize: '72px 44px',
          backgroundPosition: `${gridShiftX}px 0px`,
        }}
      />

      {/* Projected Target Silhouettes (for Simulator Mode aiming & hit detection testing) */}
      {visibleTargets.map((t) => {
        const leftPercent = 50 + (t.deltaDeg / 30) * 38;
        const closeness = Math.max(0.45, Math.min(1.25, 1.3 - t.distanceMeters / 52));
        const inCrosshair = Math.abs(t.deltaDeg) <= 7;

        return (
          <div
            key={t.id}
            style={{
              left: `${leftPercent}%`,
              top: '50%',
              transform: `translate(-50%, -50%) scale(${closeness})`,
            }}
            className="absolute flex flex-col items-center"
          >
            {/* Target name & HP bar */}
            <div className="mb-1 px-1.5 py-0.5 bg-black/75 border border-white/20 rounded-xs text-center">
              <div className="font-display text-[11px] font-bold text-white leading-none whitespace-nowrap">
                {t.name} · {Math.round(t.distanceMeters)}m
              </div>
              <div className="mt-0.5 w-14 h-1 bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${Math.max(0, (t.hp / t.maxHp) * 100)}%` }}
                  className="h-full bg-red-500"
                />
              </div>
            </div>

            {/* Tactical human silhouette peeking beside cover */}
            <div className="relative flex items-end">
              <div
                className={`relative p-1 ${
                  showDebugBoxes
                    ? 'border border-red-400/80 bg-red-500/25 rounded-sm'
                    : ''
                }`}
              >
                {showDebugBoxes && (
                  <span className="absolute -top-4 left-0 bg-red-600 text-white font-mono-num text-[9px] font-bold px-1 whitespace-nowrap">
                    MASK: PERSON
                  </span>
                )}
                <svg
                  width="62"
                  height="132"
                  viewBox="0 0 64 136"
                  className={
                    showDebugBoxes
                      ? 'text-red-400/90'
                      : inCrosshair
                        ? 'text-red-400/90'
                        : 'text-slate-200/80'
                  }
                  fill="currentColor"
                >
                  <circle cx="32" cy="18" r="11" />
                  <path d="M18 35c0-4 6-6 14-6s14 2 14 6l4 34h-8l-2-22v31h2l4 52h-10l-4-34-4 34H18l4-52h2V47l-2 22h-8l4-34z" />
                </svg>
              </div>
              {/* Adjacent tactical cover barrier illustrating wall/sofa cover blocking misses */}
              <div
                className="w-10 h-20 -ml-2 bg-slate-800/95 border border-slate-500/50 rounded-xs flex items-center justify-center"
                title="Cover Barrier"
              >
                <span className="font-mono-num text-[8px] text-slate-400 uppercase -rotate-90 tracking-widest">
                  COVER
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
