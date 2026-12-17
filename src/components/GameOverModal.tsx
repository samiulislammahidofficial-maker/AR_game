import React from 'react';
import { Award, Home, RotateCcw, Skull } from 'lucide-react';
import type { MatchStats } from '../types/game';

interface GameOverModalProps {
  stats: MatchStats;
  winnerName: string | null;
  isMultiplayer: boolean;
  onPlayAgain: () => void;
  onExitToTitle: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem.toString().padStart(2, '0')}s`;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  stats,
  winnerName,
  isMultiplayer,
  onPlayAgain,
  onExitToTitle,
}) => {
  const isVictory = stats.outcome === 'victory';
  const accuracy =
    stats.shotsFired > 0 ? Math.round((stats.hits / stats.shotsFired) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Victory Summary' : 'Match Eliminated Summary'}
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-5"
    >
      <div
        className={`max-w-md w-full bg-[#12161B] border-2 rounded-md p-6 space-y-5 ${
          isVictory ? 'border-amber-400' : 'border-red-500/70'
        }`}
      >
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            {isVictory ? (
              <Award className="w-12 h-12 text-amber-400" />
            ) : (
              <Skull className="w-12 h-12 text-red-400" />
            )}
          </div>
          <h2
            className={`font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wider leading-tight ${
              isVictory ? 'text-amber-400' : 'text-red-400'
            }`}
          >
            {isVictory ? 'WINNER WINNER CHICKEN DINNER' : 'ELIMINATED'}
          </h2>
          <p className="text-sm text-slate-300">
            {isVictory
              ? winnerName
                ? `${winnerName} is the last survivor standing!`
                : stats.causeOfEnd
              : stats.causeOfEnd}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-center">
          <div className="bg-[#0B0D0F] border border-white/10 rounded p-3">
            <div className="font-mono-num text-2xl font-bold text-amber-400">
              {stats.eliminations}
            </div>
            <div className="text-xs text-slate-400">Eliminations</div>
          </div>
          <div className="bg-[#0B0D0F] border border-white/10 rounded p-3">
            <div className="font-mono-num text-2xl font-bold text-white">
              {stats.damageDealt}
            </div>
            <div className="text-xs text-slate-400">Damage Dealt</div>
          </div>
          <div className="bg-[#0B0D0F] border border-white/10 rounded p-3">
            <div className="font-mono-num text-2xl font-bold text-sky-400">
              {accuracy}%
            </div>
            <div className="text-xs text-slate-400">
              Accuracy ({stats.hits}/{stats.shotsFired})
            </div>
          </div>
          <div className="bg-[#0B0D0F] border border-white/10 rounded p-3">
            <div className="font-mono-num text-2xl font-bold text-emerald-400">
              {formatDuration(stats.survivalSeconds)}
            </div>
            <div className="text-xs text-slate-400">
              Survived · {stats.lootCollected} Loot
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          {!isMultiplayer && (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="w-full min-h-[48px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-extrabold tracking-wider uppercase rounded flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Deploy Again</span>
            </button>
          )}
          <button
            type="button"
            data-start={isMultiplayer ? 'true' : undefined}
            onClick={onExitToTitle}
            className={`w-full min-h-[46px] px-4 py-2.5 rounded font-display text-base font-bold tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer ${
              isMultiplayer
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Return to Lobby</span>
          </button>
        </div>
      </div>
    </div>
  );
};
