import React from 'react';
import { calculateBearingDegrees, haversineDistanceMeters, shortestAngleDelta } from '../game/geo';
import type { Coordinates, MatchMode, RemotePlayer, SimulatedTarget, TeamId } from '../types/game';

interface SimulatorBackdropProps {
  headingDeg: number;
  scoped: boolean;
  playerCoords: Coordinates;
  remotePlayers: RemotePlayer[];
  selfUid: string | null;
  simulatedTargets: SimulatedTarget[];
  isMultiplayer: boolean;
  matchMode?: MatchMode;
  selfTeam?: TeamId;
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
  matchMode = 'ffa',
  selfTeam = 'none',
  showDebugBoxes,
}) => {
  const gridShiftX = -((headingDeg % 360) * 6);

  const useRoster = isMultiplayer || matchMode === '2v2';

  const targetsToRender = useRoster
    ? remotePlayers
        .filter((p) => p.uid !== selfUid && p.isAlive)
        .map((p) => {
          const dist = haversineDistanceMeters(playerCoords, { lat: p.lat, lng: p.lng });
          const bearing = calculateBearingDegrees(playerCoords, { lat: p.lat, lng: p.lng });
          const isAlly = matchMode === '2v2' && selfTeam !== 'none' && p.team === selfTeam;
          return {
            id: p.uid,
            name: p.name,
            distanceMeters: dist,
            deltaDeg: shortestAngleDelta(headingDeg, bearing),
            hp: p.hp,
            maxHp: 100,
            isAlly,
            knockedDown: p.knockedDown,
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
          isAlly: false,
          knockedDown: false,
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
      <div className="absolute inset-x-0 top-[44%] h-px bg-amber-400/20" />
      <div
        className="absolute inset-x-0 top-[44%] bottom-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(148,163,184,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.2) 1px, transparent 1px)',
          backgroundSize: '72px 44px',
          backgroundPosition: `${gridShiftX}px 0px`,
        }}
      />

      {/* Projected Target Silhouettes */}
      {visibleTargets.map((t) => {
        const leftPercent = 50 + (t.deltaDeg / 30) * 38;
        const closeness = Math.max(0.45, Math.min(1.25, 1.3 - t.distanceMeters / 52));
        const inCrosshair = Math.abs(t.deltaDeg) <= 7;

        return (
          <div
            key={t.id}
            style={{
              left: `${leftPercent}%`,
              top: t.knockedDown ? '57%' : '50%',
              transform: `translate(-50%, -50%) scale(${closeness})`,
            }}
            className="absolute flex flex-col items-center"
          >
            {/* Target name, Team Role & HP bar */}
            <div
              className={`mb-1 px-1.5 py-0.5 bg-black/80 border rounded-xs text-center ${
                t.isAlly ? 'border-cyan-400/70' : 'border-red-400/50'
              }`}
            >
              <div className="font-display text-[11px] font-bold text-white leading-none whitespace-nowrap flex items-center gap-1 justify-center">
                {useRoster && (
                  <span
                    className={`px-1 py-0.2 rounded-xs text-[9px] font-extrabold ${
                      t.isAlly ? 'bg-cyan-500/30 text-cyan-200' : 'bg-red-500/30 text-red-200'
                    }`}
                  >
                    {t.isAlly ? 'ALLY' : 'ENEMY'}
                  </span>
                )}
                <span>
                  {t.name} · {Math.round(t.distanceMeters)}m
                </span>
              </div>
              {t.knockedDown ? (
                <div className="mt-0.5 font-mono-num text-[9px] font-bold text-amber-300 uppercase">
                  KNOCKED DOWN
                </div>
              ) : (
                <div className="mt-0.5 w-16 mx-auto h-1 bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${Math.max(0, (t.hp / t.maxHp) * 100)}%` }}
                    className={`h-full ${t.isAlly ? 'bg-cyan-400' : 'bg-red-500'}`}
                  />
                </div>
              )}
            </div>

            {/* Tactical human silhouette peeking beside cover */}
            <div className="relative flex items-end">
              <div
                className={`relative p-1 ${
                  showDebugBoxes
                    ? t.isAlly
                      ? 'border border-cyan-400/80 bg-cyan-500/20 rounded-sm'
                      : 'border border-red-400/80 bg-red-500/25 rounded-sm'
                    : ''
                }`}
              >
                {showDebugBoxes && (
                  <span
                    className={`absolute -top-4 left-0 text-white font-mono-num text-[9px] font-bold px-1 whitespace-nowrap ${
                      t.isAlly ? 'bg-cyan-600' : 'bg-red-600'
                    }`}
                  >
                    {t.isAlly ? 'MASK: ALLY' : 'MASK: PERSON'}
                  </span>
                )}
                <svg
                  width="62"
                  height={t.knockedDown ? '78' : '132'}
                  viewBox="0 0 64 136"
                  className={
                    t.isAlly
                      ? 'text-cyan-400/90'
                      : showDebugBoxes || inCrosshair
                        ? 'text-red-400/90'
                        : 'text-slate-200/80'
                  }
                  fill="currentColor"
                >
                  <circle cx="32" cy="18" r="11" />
                  <path d="M18 35c0-4 6-6 14-6s14 2 14 6l4 34h-8l-2-22v31h2l4 52h-10l-4-34-4 34H18l4-52h2V47l-2 22h-8l4-34z" />
                </svg>
              </div>
              {/* Adjacent tactical cover barrier */}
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
