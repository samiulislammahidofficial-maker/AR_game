import React from 'react';
import { Award, Home, RotateCcw, Shield, Skull, Users } from 'lucide-react';
import type { MatchStats, RemotePlayer, TeamId } from '../types/game';

interface GameOverModalProps {
  stats: MatchStats;
  winnerName: string | null;
  isMultiplayer: boolean;
  is2v2?: boolean;
  winnerTeam?: TeamId;
  scoreboardPlayers?: RemotePlayer[];
  selfUid?: string | null;
  isRoomHost?: boolean;
  returningToLobby?: boolean;
  onPlayAgain: () => void;
  onReturnToLobby?: () => void;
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
  is2v2 = false,
  winnerTeam = 'none',
  scoreboardPlayers = [],
  selfUid = null,
  isRoomHost = false,
  returningToLobby = false,
  onPlayAgain,
  onReturnToLobby,
  onExitToTitle,
}) => {
  const isVictory = stats.outcome === 'victory';
  const accuracy =
    stats.shotsFired > 0 ? Math.round((stats.hits / stats.shotsFired) * 100) : 0;

  const teamWinTitle =
    winnerTeam === 'alpha'
      ? 'TEAM ALPHA WINS!'
      : winnerTeam === 'bravo'
        ? 'TEAM BRAVO WINS!'
        : isVictory
          ? 'WINNER WINNER CHICKEN DINNER'
          : 'ELIMINATED';

  const borderAccent = is2v2
    ? winnerTeam === 'alpha'
      ? 'border-sky-400'
      : winnerTeam === 'bravo'
        ? 'border-red-500'
        : 'border-amber-400'
    : isVictory
      ? 'border-amber-400'
      : 'border-red-500/70';

  const titleColor = is2v2
    ? winnerTeam === 'alpha'
      ? 'text-sky-400'
      : winnerTeam === 'bravo'
        ? 'text-red-400'
        : 'text-amber-400'
    : isVictory
      ? 'text-amber-400'
      : 'text-red-400';

  const sortedBoard = [...scoreboardPlayers].sort((a, b) => {
    if (a.team !== b.team) {
      if (a.team === winnerTeam) return -1;
      if (b.team === winnerTeam) return 1;
      return a.team.localeCompare(b.team);
    }
    if (b.eliminations !== a.eliminations) return b.eliminations - a.eliminations;
    return b.damageDealt - a.damageDealt;
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={is2v2 ? teamWinTitle : isVictory ? 'Victory Summary' : 'Match Eliminated Summary'}
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        data-testid="gameover-modal"
        className={`max-w-lg w-full bg-[#12161B] border-2 rounded-md p-5 sm:p-6 space-y-5 my-auto ${borderAccent}`}
      >
        <div className="text-center space-y-1.5">
          <div className="flex justify-center">
            {is2v2 ? (
              <Shield className={`w-12 h-12 ${titleColor}`} />
            ) : isVictory ? (
              <Award className="w-12 h-12 text-amber-400" />
            ) : (
              <Skull className="w-12 h-12 text-red-400" />
            )}
          </div>
          <h2
            data-testid="victory-headline"
            className={`font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wider leading-tight ${titleColor}`}
          >
            {teamWinTitle}
          </h2>
          {isVictory && (
            <p
              data-testid="bangla-victory-callout"
              className="font-bangla text-base sm:text-lg font-bold text-amber-300 tracking-wide"
            >
              জিতে গেছি! বিরিয়ানি খাওয়া!
            </p>
          )}
          <p className="text-sm text-slate-300">
            {is2v2
              ? stats.causeOfEnd
              : isVictory
                ? winnerName
                  ? `${winnerName} is the last survivor standing!`
                  : stats.causeOfEnd
                : stats.causeOfEnd}
          </p>
        </div>

        {/* 2v2 Compact 4-Player Scoreboard */}
        {is2v2 && sortedBoard.length > 0 ? (
          <div
            data-testid="team-victory-scoreboard"
            className="bg-[#0B0D0F] border border-white/12 rounded overflow-hidden"
          >
            <div className="grid grid-cols-12 px-3 py-2 bg-white/5 text-[10px] font-mono-num uppercase tracking-wider text-slate-400 border-b border-white/10">
              <span className="col-span-5">Player</span>
              <span className="col-span-3 text-center">Team</span>
              <span className="col-span-2 text-right">Kills</span>
              <span className="col-span-2 text-right">DMG</span>
            </div>
            <div className="divide-y divide-white/8">
              {sortedBoard.map((p) => {
                const isAlpha = p.team === 'alpha';
                const isSelf = p.uid === selfUid;
                return (
                  <div
                    key={p.uid}
                    className={`grid grid-cols-12 items-center px-3 py-2 text-xs ${
                      isSelf ? 'bg-amber-500/10' : ''
                    }`}
                  >
                    <span className="col-span-5 font-semibold text-white truncate pr-2">
                      {p.name}
                      {isSelf ? ' (You)' : ''}
                    </span>
                    <span className="col-span-3 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded font-display text-[10px] font-extrabold uppercase tracking-wider ${
                          isAlpha
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                            : 'bg-red-500/20 text-red-300 border border-red-400/40'
                        }`}
                      >
                        {isAlpha ? 'ALPHA' : 'BRAVO'}
                      </span>
                    </span>
                    <span className="col-span-2 text-right font-mono-num font-bold text-amber-300">
                      {p.eliminations}
                    </span>
                    <span className="col-span-2 text-right font-mono-num text-slate-200">
                      {Math.round(p.damageDealt)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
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
        )}

        <div className="space-y-2.5 pt-1">
          {is2v2 && onReturnToLobby ? (
            <>
              <button
                type="button"
                data-start="true"
                data-testid="return-to-lobby-btn"
                disabled={returningToLobby || (isMultiplayer && !isRoomHost)}
                onClick={onReturnToLobby}
                className="w-full min-h-[48px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-400 text-slate-950 font-display text-lg font-extrabold tracking-wider uppercase rounded flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <Users className="w-4 h-4" />
                <span>
                  {returningToLobby
                    ? 'Returning to Lobby...'
                    : isMultiplayer && !isRoomHost
                      ? 'Waiting for Host to Return to Lobby...'
                      : 'Return to Lobby (Rematch)'}
                </span>
              </button>
              <button
                type="button"
                onClick={onExitToTitle}
                className="w-full min-h-[42px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/15 rounded font-display text-sm font-bold tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Leave Room</span>
              </button>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>

        {/* Shareable Screenshot Tactical Watermark */}
        <div
          data-testid="gameover-watermark"
          className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px]"
        >
          <span className="font-display font-extrabold tracking-[0.2em] uppercase text-amber-400/90">
            MAAR SHALARE
          </span>
          <span className="font-bangla font-bold text-slate-300">
            মার শালারে • AR BATTLE ROYALE
          </span>
        </div>
      </div>
    </div>
  );
};
