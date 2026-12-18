import React, { useState } from 'react';
import { Compass, Cpu, LogIn, LogOut, Play, Shield, ShieldAlert, Swords, Users } from 'lucide-react';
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
  onCreate2v2Match: () => Promise<void>;
  onCreateFfaMatch: () => Promise<void>;
  onJoinMatch: (roomCode: string) => Promise<void>;
  onStartLocal2v2Lobby: () => void;
  onStartSoloPractice: () => void;
  lobbyError: string | null;
  busyAction: 'create-2v2' | 'create-ffa' | 'join' | null;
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
  onCreate2v2Match,
  onCreateFfaMatch,
  onJoinMatch,
  onStartLocal2v2Lobby,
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

      <main className="relative z-10 min-h-full max-w-5xl mx-auto px-5 py-6 sm:py-8 flex flex-col justify-between gap-6">
        {/* Top Brand + Account Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-500/20 pb-4">
          <div className="relative flex items-center gap-3.5">
            {/* Subtle Crosshair + Bullet-Hole Tactical Emblem Behind Logo */}
            <div className="relative shrink-0">
              <svg width="52" height="52" viewBox="0 0 56 56" aria-hidden="true" className="shrink-0">
                <defs>
                  <radialGradient id="msGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="28" cy="28" r="26" fill="url(#msGlow)" />
                <polygon
                  points="28,3 50,15 50,41 28,53 6,41 6,15"
                  fill="#12161B"
                  stroke="#F59E0B"
                  strokeWidth="2.2"
                />
                {/* Crosshair Ring */}
                <circle cx="28" cy="28" r="12" fill="none" stroke="#F8FAFC" strokeOpacity="0.85" strokeWidth="1.6" strokeDasharray="5 3" />
                <line x1="28" y1="7" x2="28" y2="17" stroke="#F59E0B" strokeWidth="2.2" />
                <line x1="28" y1="39" x2="28" y2="49" stroke="#F59E0B" strokeWidth="2.2" />
                <line x1="7" y1="28" x2="17" y2="28" stroke="#F59E0B" strokeWidth="2.2" />
                <line x1="39" y1="28" x2="49" y2="28" stroke="#F59E0B" strokeWidth="2.2" />
                {/* Bullet-hole impact fractures at center */}
                <circle cx="28" cy="28" r="4.2" fill="#0B0D0F" stroke="#EF4444" strokeWidth="1.8" />
                <path d="M28 23.5 L29.5 19.5 M32 26 L36 24 M31.5 30.5 L35.5 33 M24 29.5 L20 32 M25 25 L21 22" stroke="#FBBF24" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            </div>

            <div className="relative">
              {/* Subtle distressed crosshair & bullet-hole accent watermark behind title */}
              <svg
                aria-hidden="true"
                viewBox="0 0 260 54"
                className="pointer-events-none absolute -inset-x-2 -top-2 h-14 w-[280px] opacity-25"
              >
                <circle cx="195" cy="26" r="19" fill="none" stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="4 4" />
                <line x1="195" y1="2" x2="195" y2="50" stroke="#F59E0B" strokeWidth="1" />
                <line x1="170" y1="26" x2="220" y2="26" stroke="#F59E0B" strokeWidth="1" />
                <circle cx="228" cy="14" r="3.2" fill="#0B0D0F" stroke="#EF4444" strokeWidth="1.4" />
                <circle cx="164" cy="38" r="2.3" fill="#0B0D0F" stroke="#F59E0B" strokeWidth="1.2" />
              </svg>

              <h1
                data-testid="brand-title"
                className="relative font-display text-4xl sm:text-5xl font-extrabold tracking-[0.12em] uppercase leading-none select-none"
                style={{
                  textShadow:
                    '0 0 22px rgba(245, 158, 11, 0.42), 0 2px 0 rgba(0, 0, 0, 0.95)',
                }}
              >
                <span className="text-amber-400">MAAR</span>{' '}
                <span className="text-white">SHALARE</span>
              </h1>
              <p
                data-testid="brand-tagline"
                className="relative flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm font-semibold tracking-wider text-slate-300 mt-1"
              >
                <span className="font-bangla text-amber-300 font-bold tracking-normal">
                  মার শালারে
                </span>
                <span className="text-amber-500/70">•</span>
                <span className="font-display tracking-[0.18em] uppercase text-slate-200">
                  REAL-LIFE AR BATTLE ROYALE
                </span>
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
          {/* Left Column (7 cols): 2v2 Team Match & Multiplayer Lobby Controls */}
          <section className="lg:col-span-7 bg-[#12161B] border border-white/12 rounded-md p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold tracking-wide uppercase text-white flex items-center gap-2">
                <Swords className="w-5 h-5 text-amber-400" />
                <span>2v2 Team Match &amp; Multiplayer</span>
              </h2>
              <span className="text-xs text-slate-400 font-mono-num">
                ALPHA vs BRAVO · Synced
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

            {/* Primary Mode Buttons: Create 2v2 Room + Local 2v2 Bot Test */}
            <div className="space-y-2.5">
              <button
                type="button"
                data-testid="create-2v2-btn"
                onClick={() => void onCreate2v2Match()}
                disabled={busyAction !== null}
                className="w-full min-h-[52px] px-5 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display text-xl font-extrabold tracking-wider uppercase rounded transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Users className="w-5 h-5" />
                <span>{busyAction === 'create-2v2' ? 'Creating 2v2 Room...' : '2v2 Team Match · Create Room'}</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="local-2v2-lobby-btn"
                  onClick={onStartLocal2v2Lobby}
                  className="min-h-[44px] px-3.5 py-2 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/45 font-display text-base font-bold tracking-wider uppercase rounded transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Shield className="w-4 h-4 text-sky-400" />
                  <span>2v2 Bot Lobby (Solo Test)</span>
                </button>

                <button
                  type="button"
                  onClick={() => void onCreateFfaMatch()}
                  disabled={busyAction !== null}
                  className="min-h-[44px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-white/15 font-display text-base font-bold tracking-wider uppercase rounded transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-4 h-4 text-amber-400" />
                  <span>{busyAction === 'create-ffa' ? 'Creating...' : 'Create FFA Room'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Create a 4-character Room Code (e.g. A4K9) for up to 4 friends across Team Alpha (Blue) &amp; Team Bravo (Red), or test 2v2 instantly with bots.
              </p>
            </div>

            {/* Join Room by 4-Character Code */}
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
                    placeholder="A4K9"
                    className="w-32 sm:w-36 min-h-[46px] px-3 bg-[#0B0D0F] border border-white/20 focus:border-sky-400 focus:outline-none rounded font-mono-num text-lg font-bold tracking-[0.28em] text-center uppercase text-white placeholder:text-slate-600"
                  />
                  <button
                    type="submit"
                    disabled={busyAction !== null || roomCodeInput.length < 4}
                    className="flex-1 min-h-[46px] px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display text-lg font-extrabold tracking-wider uppercase rounded transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {busyAction === 'join' ? 'Joining...' : 'Join Room'}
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

            {/* Instant Solo / Simulator Practice */}
            <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-200">
                  Solo / Simulator Practice
                </div>
                <p className="text-xs text-slate-400">
                  Drop directly into the AR arena with 3D weapons &amp; AI hit detection.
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

          {/* Right Column (5 cols): Hardware Readiness, Motion Sensors & Personal Best */}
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
                  ? 'MAAR SHALARE pixel-accurate person mask (center + 5×5 check) active on rear camera.'
                  : aiStatus === 'loading'
                    ? 'MAAR SHALARE initializing MediaPipe selfie_segmenter vision model...'
                    : aiError || 'Using compass & simulator target mask.'}
              </p>
            </div>

            {/* Test / Simulator Mode Toggle */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div>
                <div className="text-sm font-semibold text-white">Test / Simulator Mode</div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Enables WASD/D-pad walking bob, mouse weapon sway, and quick Revive testing indoors.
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

            {/* iOS Gyroscope, Motion & Compass Permission Button */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div>
                <div className="text-sm font-semibold text-white">Gyroscope &amp; Motion (iOS)</div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {compassPermissionState === 'granted'
                    ? 'Live gyro tilt, walking bob, and compass active.'
                    : compassPermissionState === 'denied'
                      ? 'Permission denied. Mouse & Simulator controls active.'
                      : 'Authorize gyroscope, accelerometer & compass sensors.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestCompassPermission}
                className="min-h-[42px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-white/20 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-amber-400" />
                <span>
                  {compassPermissionState === 'granted' ? 'Sensors Active' : 'Enable Sensors'}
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

        <footer className="text-center text-xs text-slate-400 font-mono-num pt-1">
          WASD Move · Mouse/Gyro Aim &amp; Sway · Space/Tap Fire · R Reload · Z 2x ADS · 1/2 Swap · M Map · Esc Pause
        </footer>
      </main>
    </div>
  );
};
