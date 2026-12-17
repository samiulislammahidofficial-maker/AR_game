import React, { useState } from 'react';
import { Compass, Cpu, LogIn, LogOut, Play, ShieldAlert, Users } from 'lucide-react';
import type { AiModelStatus, PersonalBest } from '../types/game';
import { sanitizeRoomCode } from '../game/combat';

interface TitleScreenProps {
  aiStatus: AiModelStatus;
  aiError: string | null;
  simulatorMode: boolean;
  onToggleSimulatorMode: () => void;
  compassPermissionState: 'prompt' | 'granted' | 'denied' | 'unsupported';
  onRequestCompassPermission: () => void;
  userDisplayName: string | null;
  userEmail: string | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  onCreateMatch: () => Promise<void>;
  onJoinMatch: (roomCode: string) => Promise<void>;
  onStartSoloPractice: () => void;
  lobbyError: string | null;
  busyAction: 'create' | 'join' | null;
  personalBest: PersonalBest;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  aiStatus,
  aiError,
  simulatorMode,
  onToggleSimulatorMode,
  compassPermissionState,
  onRequestCompassPermission,
  userDisplayName,
  userEmail,
  authLoading,
  onSignIn,
  onSignOut,
  playerName,
  onPlayerNameChange,
  onCreateMatch,
  onJoinMatch,
  onStartSoloPractice,
  lobbyError,
  busyAction,
  personalBest,
}) => {
  const [roomCodeInput, setRoomCodeInput] = useState('');

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onJoinMatch(roomCodeInput);
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#0B0D0F] text-[#F8FAFC] overflow-y-auto">
      {/* Subtle Tactical Topographic Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 75% 22%, rgba(245, 158, 11, 0.16), transparent 46%), linear-gradient(to right, rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.08) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      />

      <main className="relative z-10 min-h-full max-w-5xl mx-auto px-5 py-6 sm:py-10 flex flex-col justify-between gap-6">
        {/* Top Brand + Account Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            {/* Bespoke Inline SVG Tactical Emblem */}
            <svg width="40" height="40" viewBox="0 0 44 44" aria-hidden="true" className="shrink-0">
              <polygon
                points="22,2 40,12 40,32 22,42 4,32 4,12"
                fill="#14191F"
                stroke="#F59E0B"
                strokeWidth="2.2"
              />
              <circle cx="22" cy="22" r="9" fill="none" stroke="#F8FAFC" strokeWidth="1.8" />
              <line x1="22" y1="8" x2="22" y2="15" stroke="#F59E0B" strokeWidth="2" />
              <line x1="22" y1="29" x2="22" y2="36" stroke="#F59E0B" strokeWidth="2" />
              <line x1="8" y1="22" x2="15" y2="22" stroke="#F59E0B" strokeWidth="2" />
              <line x1="29" y1="22" x2="36" y2="22" stroke="#F59E0B" strokeWidth="2" />
              <circle cx="22" cy="22" r="2.4" fill="#EF4444" />
            </svg>
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wider uppercase leading-none text-white">
                DROPZONE AR
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Real-Life AR Battle Royale · Live AI Vision · GPS Blue Zone
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {authLoading ? (
              <span className="text-slate-400 font-mono-num">Checking account...</span>
            ) : userEmail ? (
              <div className="flex items-center gap-3">
                <span className="text-slate-300 font-medium truncate max-w-[180px]">
                  {userDisplayName || userEmail}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[38px] px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-white/15 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[40px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded border border-white/20 flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-amber-400" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>

        {/* Main 2-Column Tactical Staging Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (7 cols): Multiplayer Match Lobby Controls */}
          <section className="lg:col-span-7 bg-[#12161B] border border-white/12 rounded-md p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold tracking-wide uppercase text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-400" />
                <span>Multiplayer Room</span>
              </h2>
              <span className="text-xs text-slate-400 font-mono-num">
                Firebase Sync · 4-Char Code
              </span>
            </div>

            {/* Callsign Input */}
            <div>
              <label
                htmlFor="player-callsign"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Player Name
              </label>
              <input
                id="player-callsign"
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => onPlayerNameChange(e.target.value)}
                placeholder="Enter your callsign (e.g. Ghost)"
                className="w-full min-h-[44px] px-3.5 py-2 bg-[#0B0D0F] border border-white/20 focus:border-amber-400 focus:outline-none rounded text-sm text-white placeholder:text-slate-500"
              />
            </div>

            {/* Create Match Action */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => void onCreateMatch()}
                disabled={busyAction !== null}
                className="w-full min-h-[50px] px-5 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display text-xl font-extrabold tracking-wider uppercase rounded transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>{busyAction === 'create' ? 'Creating Room...' : 'Create Match'}</span>
              </button>
              <p className="text-xs text-slate-400 mt-1.5">
                Generates a 4-character Room Code (e.g. X7K2) and syncs your loot drops &amp; Blue Zone as Host.
              </p>
            </div>

            {/* Divider */}
            <div className="border-t border-white/10 pt-4">
              <form onSubmit={handleJoinSubmit} className="space-y-2.5">
                <label
                  htmlFor="room-code-input"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Join Match by Room Code
                </label>
                <div className="flex items-stretch gap-2.5">
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={4}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(sanitizeRoomCode(e.target.value))}
                    placeholder="X7K2"
                    className="w-32 sm:w-36 min-h-[46px] px-3 bg-[#0B0D0F] border border-white/20 focus:border-sky-400 focus:outline-none rounded font-mono-num text-lg font-bold tracking-[0.28em] text-center uppercase text-white placeholder:text-slate-600"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || roomCodeInput.length < 4}
                    className="flex-1 min-h-[46px] px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display text-lg font-extrabold tracking-wider uppercase rounded transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {busyAction === 'join' ? 'Joining...' : 'Join Match'}
                  </button>
                </div>
              </form>
            </div>

            {lobbyError && (
              <div
                role="alert"
                className="p-3 bg-red-950/70 border border-red-500/50 rounded text-xs text-red-200 flex items-start gap-2"
              >
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{lobbyError}</span>
              </div>
            )}

            {/* Instant Solo Indoor Practice (Simulator) */}
            <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-200">
                  Instant Solo / Indoor Test Run
                </div>
                <p className="text-xs text-slate-400">
                  Launch directly into the AR HUD without waiting for a lobby.
                </p>
              </div>
              <button
                type="button"
                data-start="true"
                onClick={onStartSoloPractice}
                className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40 font-display text-base font-bold tracking-wider uppercase rounded cursor-pointer whitespace-nowrap"
              >
                Launch Solo Test
              </button>
            </div>
          </section>

          {/* Right Column (5 cols): Hardware Readiness, Simulator Mode & Personal Best */}
          <section className="lg:col-span-5 bg-[#12161B] border border-white/12 rounded-md p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-2xl font-bold tracking-wide uppercase text-white">
              Field Systems
            </h2>

            {/* AI Vision Model Loading Status */}
            <div className="space-y-1.5 pb-4 border-b border-white/10">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-semibold text-slate-200">
                  <Cpu className="w-4 h-4 text-sky-400" />
                  <span>MediaPipe Selfie Segmenter</span>
                </span>
                <span
                  data-testid="ai-status"
                  className={`font-mono-num text-xs font-bold ${
                    aiStatus === 'ready'
                      ? 'text-emerald-400'
                      : aiStatus === 'error'
                        ? 'text-amber-400'
                        : 'text-sky-300'
                  }`}
                >
                  {aiStatus === 'ready'
                    ? 'READY'
                    : aiStatus === 'loading'
                      ? 'LOADING...'
                      : aiStatus === 'error'
                        ? 'FALLBACK'
                        : 'IDLE'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {aiStatus === 'ready'
                  ? 'Pixel-accurate person mask (center + 5×5 check) active on rear camera.'
                  : aiStatus === 'loading'
                    ? 'Loading MediaPipe selfie_segmenter vision model...'
                    : aiError || 'Using compass & simulator target mask.'}
              </p>
            </div>

            {/* Test / Simulator Mode Toggle */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div>
                <div className="text-sm font-semibold text-white">Test / Simulator Mode</div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Adds D-pad / WASD GPS walking and a 0°–360° compass slider for indoor testing.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={simulatorMode}
                aria-label="Toggle Test Simulator Mode"
                onClick={onToggleSimulatorMode}
                className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer ${
                  simulatorMode ? 'bg-amber-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    simulatorMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* iOS Compass Permission Button */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div>
                <div className="text-sm font-semibold text-white">Compass Sensor (iOS)</div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {compassPermissionState === 'granted'
                    ? 'Live device compass active.'
                    : compassPermissionState === 'denied'
                      ? 'Permission denied. Use Simulator slider.'
                      : 'Authorize orientation sensor for live AR loot.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestCompassPermission}
                className="min-h-[42px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-white/20 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-amber-400" />
                <span>
                  {compassPermissionState === 'granted' ? 'Compass Active' : 'Enable Compass'}
                </span>
              </button>
            </div>

            {/* Personal Best Stats */}
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="bg-[#0B0D0F] border border-white/10 rounded p-2.5">
                <div className="font-mono-num text-xl font-bold text-amber-400">
                  {personalBest.victories}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Wins</div>
              </div>
              <div className="bg-[#0B0D0F] border border-white/10 rounded p-2.5">
                <div className="font-mono-num text-xl font-bold text-white">
                  {personalBest.bestEliminations}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Best Kills</div>
              </div>
              <div className="bg-[#0B0D0F] border border-white/10 rounded p-2.5">
                <div className="font-mono-num text-xl font-bold text-sky-400">
                  {personalBest.bestDamage}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Best DMG</div>
              </div>
            </div>
          </section>
        </div>

        {/* Clean Flat Single-Line Control Hint */}
        <footer className="text-center text-xs text-slate-400 font-mono-num pt-2">
          WASD Move · Slider Rotate · Space/Tap Fire · R Reload · Z 2x Scope · M Map · Esc Pause
        </footer>
      </main>
    </div>
  );
};
