import React, { useState } from 'react';
import { Check, Copy, Crown, Play, Users, X } from 'lucide-react';
import type { MultiplayerRoom, RemotePlayer } from '../types/game';

interface LobbyModalProps {
  room: MultiplayerRoom;
  players: RemotePlayer[];
  selfUid: string | null;
  lootCount: number;
  starting: boolean;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  room,
  players,
  selfUid,
  lootCount,
  starting,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = Boolean(selfUid && room.hostId === selfUid);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0D0F]/95 flex items-center justify-center p-5">
      <div className="max-w-lg w-full bg-[#12161B] border border-white/15 rounded-md p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-mono-num text-amber-400 uppercase tracking-widest">
              Multiplayer Staging Lobby
            </p>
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
        <div className="bg-[#0B0D0F] border border-amber-400/40 rounded p-4 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400">Share Room Code</div>
            <div
              data-testid="lobby-room-code"
              className="font-mono-num text-3xl font-bold tracking-[0.28em] text-amber-400 mt-0.5"
            >
              {room.code}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-white/20 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy Code'}</span>
          </button>
        </div>

        {/* Synced Roster */}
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
              <li
                key={p.uid}
                className="px-3.5 py-2.5 flex items-center justify-between text-sm"
              >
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

        {/* Launch Action */}
        {isHost ? (
          <button
            type="button"
            data-start="true"
            onClick={onStartMatch}
            disabled={starting}
            className="w-full min-h-[50px] px-5 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display text-xl font-extrabold tracking-wider uppercase rounded flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{starting ? 'Deploying Squad...' : 'Start Match'}</span>
          </button>
        ) : (
          <div className="p-3.5 bg-slate-900 border border-sky-400/30 rounded text-center text-sm text-sky-200">
            Waiting for Host to start the match...
          </div>
        )}
      </div>
    </div>
  );
};
