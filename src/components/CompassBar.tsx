import React from 'react';
import { getCardinalDirection, normalizeAngleDegrees } from '../game/geo';
import type { TeamId } from '../types/game';

interface CompassBarProps {
  headingDeg: number;
  aliveCount: number;
  zoneSecondsLeft: number;
  zoneRadiusMeters: number;
  zonePhase: number;
  isOutsideZone: boolean;
  distanceFromZoneEdge: number;
  prepPaused?: boolean;
  teamScoreboard?: {
    alphaAlive: number;
    bravoAlive: number;
    selfTeam: TeamId;
  } | null;
}

const COMPASS_POINTS: Array<{ deg: number; label: string; major: boolean }> = [
  { deg: 0, label: 'N', major: true },
  { deg: 15, label: '15', major: false },
  { deg: 30, label: '30', major: false },
  { deg: 45, label: 'NE', major: true },
  { deg: 60, label: '60', major: false },
  { deg: 75, label: '75', major: false },
  { deg: 90, label: 'E', major: true },
  { deg: 105, label: '105', major: false },
  { deg: 120, label: '120', major: false },
  { deg: 135, label: 'SE', major: true },
  { deg: 150, label: '150', major: false },
  { deg: 165, label: '165', major: false },
  { deg: 180, label: 'S', major: true },
  { deg: 195, label: '195', major: false },
  { deg: 210, label: '210', major: false },
  { deg: 225, label: 'SW', major: true },
  { deg: 240, label: '240', major: false },
  { deg: 255, label: '255', major: false },
  { deg: 270, label: 'W', major: true },
  { deg: 285, label: '285', major: false },
  { deg: 300, label: '300', major: false },
  { deg: 315, label: 'NW', major: true },
  { deg: 330, label: '330', major: false },
  { deg: 345, label: '345', major: false },
];

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const CompassBar: React.FC<CompassBarProps> = ({
  headingDeg,
  aliveCount,
  zoneSecondsLeft,
  zoneRadiusMeters,
  zonePhase,
  isOutsideZone,
  distanceFromZoneEdge,
  prepPaused = false,
  teamScoreboard = null,
}) => {
  const normalized = normalizeAngleDegrees(headingDeg);
  const roundedHeading = Math.round(normalized) % 360;
  const cardinal = getCardinalDirection(normalized);

  const visibleTicks = COMPASS_POINTS.map((pt) => {
    let delta = pt.deg - normalized;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    return { ...pt, delta };
  }).filter((pt) => Math.abs(pt.delta) <= 68);

  return (
    <div className="pointer-events-none fixed top-2 left-2 right-[108px] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-30 flex flex-col items-center sm:w-[372px]">
      {/* Compass Ribbon */}
      <div className="relative w-full h-9 overflow-hidden bg-black/60 border-b border-white/20 rounded-sm">
        <div
          aria-hidden="true"
          className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-amber-400 z-10"
        />

        {visibleTicks.map((tick) => {
          const leftPercent = 50 + (tick.delta / 65) * 48;
          const isNorth = tick.label === 'N';
          return (
            <div
              key={tick.deg}
              style={{ left: `${leftPercent}%` }}
              className="absolute top-0 bottom-0 -translate-x-1/2 flex flex-col items-center justify-end pb-1"
            >
              <span
                className={`leading-none hud-text-shadow ${
                  tick.major
                    ? isNorth
                      ? 'font-display text-sm font-extrabold text-amber-400'
                      : 'font-display text-sm font-bold text-white'
                    : 'font-mono-num text-[10px] text-slate-400'
                }`}
              >
                {tick.label}
              </span>
              <span
                className={`mt-0.5 block w-px ${
                  tick.major ? 'h-2 bg-white/80' : 'h-1.5 bg-white/35'
                }`}
              />
            </div>
          );
        })}
      </div>

      {/* Compact Numeric Heading + Team Scoreboard (or Alive) + Zone Timer Row */}
      <div className="mt-1 flex items-center justify-center gap-2 sm:gap-2.5 px-2.5 py-0.5 bg-black/70 rounded-sm border border-white/12 text-xs hud-text-shadow">
        <div className="flex items-baseline gap-1">
          <span className="font-mono-num font-bold text-amber-400">{roundedHeading}°</span>
          <span className="font-display text-xs font-bold text-slate-300">{cardinal}</span>
        </div>

        <span aria-hidden="true" className="text-white/25">
          |
        </span>

        {teamScoreboard ? (
          <div
            data-testid="team-scoreboard"
            aria-label={`Team Alpha ${teamScoreboard.alphaAlive} alive versus Team Bravo ${teamScoreboard.bravoAlive} alive`}
            className="flex items-center gap-1.5 font-display text-xs font-extrabold tracking-wider uppercase whitespace-nowrap"
          >
            <span className="text-sky-400">
              ALPHA{' '}
              <span className="font-mono-num px-1 py-0.5 bg-sky-500/25 border border-sky-400/50 rounded-sm text-sky-200">
                {teamScoreboard.alphaAlive}
              </span>
            </span>
            <span className="text-[10px] text-slate-400 font-semibold lowercase">vs</span>
            <span className="text-red-400">
              <span className="font-mono-num px-1 py-0.5 bg-red-500/25 border border-red-400/50 rounded-sm text-red-200">
                {teamScoreboard.bravoAlive}
              </span>{' '}
              BRAVO
            </span>
          </div>
        ) : (
          <div className="flex items-baseline gap-1" aria-label={`Alive players: ${aliveCount}`}>
            <span className="font-mono-num font-bold text-white">{aliveCount}</span>
            <span className="text-[10px] tracking-wider uppercase text-slate-300 font-semibold">
              Alive
            </span>
          </div>
        )}

        <span aria-hidden="true" className="text-white/25">
          |
        </span>

        <div
          className={`flex items-baseline gap-1 whitespace-nowrap ${
            prepPaused ? 'text-amber-300' : isOutsideZone ? 'text-sky-300' : 'text-sky-400'
          }`}
          aria-label={
            prepPaused
              ? 'Blue zone paused during preparation phase'
              : `Zone phase ${zonePhase}, radius ${Math.round(zoneRadiusMeters)} meters, next shrink in ${Math.ceil(zoneSecondsLeft)} seconds`
          }
        >
          <span
            className={`text-[10px] uppercase font-semibold tracking-wider ${
              prepPaused ? 'text-amber-300/90' : 'text-sky-300/80'
            }`}
          >
            {prepPaused ? 'PREP' : `Z${zonePhase}`}
          </span>
          <span className="font-mono-num font-bold">
            {prepPaused ? 'PAUSED' : formatTimer(zoneSecondsLeft)}
          </span>
          {!prepPaused && (
            <span className="hidden sm:inline font-mono-num text-[10px] text-slate-300">
              ({Math.round(zoneRadiusMeters)}m)
            </span>
          )}
        </div>
      </div>

      {isOutsideZone && !prepPaused && (
        <div
          role="status"
          className="mt-1 px-2.5 py-0.5 bg-sky-600/85 border border-sky-300/60 text-white text-[11px] font-bold tracking-wide uppercase rounded-sm hud-text-shadow"
        >
          Outside Blue Zone · {Math.ceil(distanceFromZoneEdge)}m to Safety (-3 HP/s)
        </div>
      )}
    </div>
  );
};
