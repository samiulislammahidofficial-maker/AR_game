import React, { useState } from 'react';
import { Bot, Check, Copy, Crown, Play, Plus, Shield, Users, X } from 'lucide-react';
import { canJoinTeamSlot, canStart2v2Match, TEAM_MAX_PLAYERS } from '../game/teamBattle';
import type { MultiplayerRoom, RemotePlayer } from '../types/game';

interface LobbyModalProps {
  room: MultiplayerRoom;
  players: RemotePlayer[];
  selfUid: string | null;
  lootCount: number;
  starting: boolean;
  isLocalBotRoom?: boolean;
  onSwitchTeam: (team: 'alpha' | 'bravo') => void;
  onToggleReady: () => void;
  onToggleFillWithBots: () => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  room,
  players,
  selfUid,
  lootCount,
  starting,
  isLocalBotRoom = false,
  onSwitchTeam,
  onToggleReady,
  onToggleFillWithBots,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = Boolean(selfUid && room.hostId === selfUid);
  const selfPlayer = players.find((p) => p.uid === selfUid) ?? null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const alphaPlayers = players.filter((p) => p.team === 'alpha');
  const bravoPlayers = players.filter((p) => p.team === 'bravo');
  const canStart =
    room.mode === '2v2' ? canStart2v2Match(players, room.fillWithBots) : players.length >= 1;

  const renderTeamCard = (
    teamId: 'alpha' | 'bravo',
    title: string,
    teamPlayers: RemotePlayer[],
  ) => {
    const isAlpha = teamId === 'alpha';
    const borderClass = isAlpha ? 'border-sky-500/50' : 'border-red-500/50';
    const headerBgClass = isAlpha ? 'bg-sky-500/15 text-sky-300' : 'bg-red-500/15 text-red-300';
    const slotAccentClass = isAlpha
      ? 'border-sky-500/35 hover:border-sky-400 hover:bg-sky-500/10 text-sky-300'
      : 'border-red-500/35 hover:border-red-400 hover:bg-red-500/10 text-red-300';

    const slots = Array.from({ length: TEAM_MAX_PLAYERS }, (_, i) => teamPlayers[i] ?? null);
    const canSwitchHere =
      Boolean(selfUid) &&
      selfPlayer?.team !== teamId &&
      canJoinTeamSlot(players, selfUid || '', teamId);

    return (
      <div
        data-testid={`team-card-${teamId}`}
        className={`bg-[#0B0D0F] border ${borderClass} rounded-md overflow-hidden flex flex-col`}
      >
        <div
          className={`px-3.5 py-2.5 flex items-center justify-between border-b border-white/10 ${headerBgClass}`}
        >
          <span className="font-display text-lg font-extrabold tracking-wider uppercase flex items-center gap-1.5">
            <Shield className="w-4 h-4" />
            <span>{title}</span>
          </span>
          <span className="font-mono-num text-xs font-bold">
            {teamPlayers.length}/{TEAM_MAX_PLAYERS}
          </span>
        </div>

        <div className="p-3 space-y-2.5 flex-1">
          {slots.map((occupant, slotIdx) => {
            if (occupant) {
              const isSelf = occupant.uid === selfUid;
              return (
                <div
                  key={occupant.uid}
                  className={`px-3 py-2.5 rounded border flex items-center justify-between gap-2 ${
                    isSelf
                      ? isAlpha
                        ? 'bg-sky-500/15 border-sky-400/60'
                        : 'bg-red-500/15 border-red-400/60'
                      : 'bg-[#141920] border-white/12'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {occupant.isHost ? (
                      <Crown className="w-4 h-4 text-amber-400 shrink-0" aria-label="Host" />
                    ) : occupant.isBot ? (
                      <Bot className="w-4 h-4 text-slate-400 shrink-0" aria-label="Bot" />
                    ) : (
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="text-sm font-semibold text-white truncate">
                      {occupant.name}
                      {isSelf ? ' (You)' : ''}
                    </span>
                  </div>
                  <span
                    className={`font-mono-num text-[11px] font-bold shrink-0 px-1.5 py-0.5 rounded ${
                      occupant.ready
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-slate-800 text-slate-400 border border-white/10'
                    }`}
                  >
                    {occupant.ready ? 'READY' : 'WAIT'}
                  </span>
                </div>
              );
            }

            // Open Slot: Tappable to join or switch teams!
            return (
              <button
                key={`${teamId}-empty-${slotIdx}`}
                type="button"
                disabled={!canSwitchHere}
                onClick={() => onSwitchTeam(teamId)}
                aria-label={`Join ${title} Slot ${slotIdx + 1}`}
                data-testid={`join-${teamId}-slot-${slotIdx + 1}`}
                className={`w-full min-h-[44px] px-3 py-2 rounded border border-dashed flex items-center justify-between text-xs font-semibold transition-colors ${
                  canSwitchHere
                    ? `${slotAccentClass} cursor-pointer`
                    : 'border-white/10 text-slate-500 cursor-default'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {canSwitchHere
                      ? `Tap to Switch to ${isAlpha ? 'Alpha' : 'Bravo'}`
                      : room.fillWithBots
                        ? 'Auto-Fill with Bot on Start'
                        : 'Open Slot'}
                  </span>
                </span>
                <span className="font-mono-num text-[10px] opacity-75">SLOT {slotIdx + 1}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0D0F]/95 flex items-center justify-center p-4 overflow-y-auto">
      <div
        data-testid="lobby-modal"
        className="max-w-2xl w-full bg-[#12161B] border border-white/15 rounded-md p-5 sm:p-6 space-y-5 my-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-xs font-extrabold tracking-[0.18em] uppercase text-amber-400">
                MAAR SHALARE
              </span>
              <span className="font-bangla text-xs font-bold text-amber-200/90">মার শালারে</span>
              <span className="text-slate-600">·</span>
              <p className="text-xs font-mono-num text-slate-300 uppercase tracking-widest">
                {room.mode === '2v2'
                  ? isLocalBotRoom
                    ? '2v2 Bot Test Lobby'
                    : '2v2 Team Battle Lobby'
                  : 'Multiplayer Lobby'}
              </p>
            </div>
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mt-0.5">
              Room {room.code}
            </h2>
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="Leave room"
            className="min-w-[44px] min-h-[44px] p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shareable 4-Character Room Code Box */}
        <div className="bg-[#0B0D0F] border border-amber-400/40 rounded p-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400">
              {isLocalBotRoom ? 'Local Practice Room Code' : 'Share 4-Char Room Code (Up to 4 Players)'}
            </div>
            <div
              data-testid="lobby-room-code"
              className="font-mono-num text-3xl font-bold tracking-[0.28em] text-amber-400 mt-0.5"
            >
              {room.code}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline font-mono-num text-xs text-slate-400">
              {lootCount} Loot · {Math.round(room.zoneRadius)}m Zone
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[42px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-white/20 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>
        </div>

        {/* 2v2 Side-by-Side Team Cards OR Classic FFA List */}
        {room.mode === '2v2' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {renderTeamCard('alpha', 'TEAM ALPHA', alphaPlayers)}
              {renderTeamCard('bravo', 'TEAM BRAVO', bravoPlayers)}
            </div>

            {/* Player READY Toggle + Host Fill-with-Bots Toggle */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <button
                type="button"
                data-testid="lobby-ready-btn"
                onClick={onToggleReady}
                className={`min-h-[44px] px-4 py-2 rounded font-display text-base font-bold tracking-wider uppercase border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  selfPlayer?.ready
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60 hover:bg-emerald-500/30'
                    : 'bg-slate-800 text-white border-white/20 hover:bg-slate-700'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{selfPlayer?.ready ? 'Ready (Click to Cancel)' : 'Mark Ready'}</span>
              </button>

              {isHost && (
                <div className="flex items-center justify-between sm:justify-end gap-3 bg-[#0B0D0F] border border-white/12 rounded px-3.5 py-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Bot className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="font-semibold text-slate-200">
                      Fill Empty Slots with Bots
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    data-testid="fill-bots-toggle"
                    aria-checked={room.fillWithBots}
                    aria-label="Fill Empty Slots with Bots"
                    onClick={onToggleFillWithBots}
                    className={`relative shrink-0 w-11 h-6 rounded-full transition-colors cursor-pointer ${
                      room.fillWithBots ? 'bg-amber-500' : 'bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                        room.fillWithBots ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-400" />
                <span>Squad Roster ({players.length})</span>
              </span>
              <span className="font-mono-num text-slate-400">
                {lootCount} Loot Synced · {Math.round(room.zoneRadius)}m Zone
              </span>
            </div>

            <ul className="divide-y divide-white/10 bg-[#0B0D0F] border border-white/10 rounded max-h-48 overflow-y-auto">
              {players.map((p) => (
                <li key={p.uid} className="px-3.5 py-2.5 flex items-center justify-between text-sm">
                  <span className="font-semibold text-white flex items-center gap-2">
                    {p.isHost && <Crown className="w-4 h-4 text-amber-400" aria-label="Host" />}
                    <span>
                      {p.name}
                      {p.uid === selfUid ? ' (You)' : ''}
                    </span>
                  </span>
                  <span className="font-mono-num text-xs text-emerald-400">READY</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Host Start Match Action */}
        {isHost ? (
          <div className="space-y-1.5">
            <button
              type="button"
              data-start="true"
              data-testid="lobby-start-match-btn"
              onClick={onStartMatch}
              disabled={starting || !canStart}
              className="w-full min-h-[50px] px-5 py-3 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display text-xl font-extrabold tracking-wider uppercase rounded flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>{starting ? 'Deploying Teams...' : 'Start Match'}</span>
            </button>
            {room.mode === '2v2' && !canStart && (
              <p className="text-center text-xs text-amber-300/90">
                Need at least 1 player on each team (2–4 players), or enable &ldquo;Fill Empty Slots with Bots&rdquo; for solo testing.
              </p>
            )}
          </div>
        ) : (
          <div className="p-3.5 bg-slate-900 border border-sky-400/30 rounded text-center text-sm text-sky-200">
            Waiting for Host to start the 2v2 match...
          </div>
        )}
      </div>
    </div>
  );
};
