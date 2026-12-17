import React from 'react';
import { HeartPulse, ShieldAlert } from 'lucide-react';
import { REVIVE_RANGE_METERS } from '../game/teamBattle';

interface KnockdownReviveHudProps {
  selfKnockedDown: boolean;
  selfBleedOutSeconds: number;
  teammateKnockedDown: boolean;
  teammateName: string | null;
  teammateDistanceMeters: number;
  teammateBleedOutSeconds: number;
  canReviveNow: boolean;
  revivingProgress: number; // 0..1 over 3 seconds
  friendlyFireWarning: string | null;
  onStartRevive: () => void;
  onCancelRevive: () => void;
}

export const KnockdownReviveHud: React.FC<KnockdownReviveHudProps> = ({
  selfKnockedDown,
  selfBleedOutSeconds,
  teammateKnockedDown,
  teammateName,
  teammateDistanceMeters,
  teammateBleedOutSeconds,
  canReviveNow,
  revivingProgress,
  friendlyFireWarning,
  onStartRevive,
  onCancelRevive,
}) => {
  const isChanneling = revivingProgress > 0;

  return (
    <>
      {/* Friendly-Fire Protection Warning Banner */}
      {friendlyFireWarning && (
        <div
          role="status"
          data-testid="friendly-fire-warning"
          className="pointer-events-none fixed top-[41%] left-1/2 -translate-x-1/2 z-30 px-3 py-1 bg-sky-950/90 border border-cyan-400/70 rounded-sm text-cyan-200 font-display text-xs font-extrabold tracking-wider uppercase flex items-center gap-1.5 shadow-lg"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{friendlyFireWarning}</span>
        </div>
      )}

      {/* Self KNOCKED DOWN State (30s Bleed-Out Timer, Cannot Shoot) */}
      {selfKnockedDown && (
        <div
          data-testid="self-knocked-down-banner"
          className="pointer-events-none fixed top-[60%] left-1/2 -translate-x-1/2 z-30 w-64 sm:w-72 bg-red-950/90 border-2 border-red-500 rounded-md px-3.5 py-2.5 text-center shadow-xl"
        >
          <div className="flex items-center justify-center gap-1.5 font-display text-lg font-extrabold tracking-wider uppercase text-red-200">
            <HeartPulse className="w-5 h-5 text-red-400 animate-pulse" />
            <span>KNOCKED DOWN</span>
          </div>
          <div className="font-mono-num text-xs text-amber-300 font-bold mt-0.5">
            Bleed-out in {Math.max(0, Math.ceil(selfBleedOutSeconds))}s · Cannot Shoot
          </div>
          <div className="mt-1.5 h-1.5 w-full bg-black/60 rounded-full overflow-hidden">
            <div
              className="h-full bg-red-500 transition-all duration-150"
              style={{ width: `${Math.max(0, Math.min(100, (selfBleedOutSeconds / 30) * 100))}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-300 mt-1">
            Waiting for {teammateName || 'teammate'} to revive you...
          </div>
        </div>
      )}

      {/* Teammate Knocked Down -> Glowing REVIVE TEAMMATE 3-Second Channel Button */}
      {!selfKnockedDown && teammateKnockedDown && teammateName && (
        <div
          data-testid="revive-teammate-panel"
          className="pointer-events-auto fixed top-[61%] left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5"
        >
          {canReviveNow ? (
            <button
              type="button"
              data-testid="revive-teammate-btn"
              onPointerDown={onStartRevive}
              onClick={onStartRevive}
              className="relative overflow-hidden min-w-[216px] min-h-[48px] px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-2 border-emerald-200 rounded-md font-display text-base font-extrabold tracking-wider uppercase shadow-[0_0_24px_rgba(16,185,129,0.55)] cursor-pointer flex items-center justify-center gap-2"
            >
              {/* 3-Second Channel Fill Bar */}
              {isChanneling && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 bg-cyan-300/60 transition-all duration-75"
                  style={{ width: `${Math.round(revivingProgress * 100)}%` }}
                />
              )}
              <HeartPulse className="w-5 h-5 relative z-10 animate-pulse" />
              <span className="relative z-10">
                {isChanneling
                  ? `REVIVING ${teammateName}... ${Math.max(0.1, (1 - revivingProgress) * 3).toFixed(1)}s`
                  : `REVIVE ${teammateName}`}
              </span>
            </button>
          ) : (
            <div className="px-3 py-1.5 bg-black/80 border border-red-400/60 rounded text-xs text-red-200 font-semibold text-center">
              {teammateName} KNOCKED ({Math.ceil(teammateBleedOutSeconds)}s) · Move within{' '}
              {REVIVE_RANGE_METERS}m ({Math.round(teammateDistanceMeters)}m away)
            </div>
          )}

          {isChanneling && (
            <button
              type="button"
              onClick={onCancelRevive}
              className="px-2.5 py-0.5 bg-black/75 border border-white/20 rounded text-[11px] text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel Revive
            </button>
          )}
        </div>
      )}
    </>
  );
};
