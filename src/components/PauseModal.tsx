import React from 'react';
import { Eye, Home, MessageSquareQuote, Play, RotateCcw, Sliders, Volume2, VolumeX } from 'lucide-react';

interface PauseModalProps {
  simulatorMode: boolean;
  onToggleSimulatorMode: () => void;
  showDebugBoxes: boolean;
  onToggleDebugBoxes: () => void;
  muted: boolean;
  onToggleMute: () => void;
  deshiVoiceEnabled: boolean;
  onToggleDeshiVoice: () => void;
  isMultiplayer: boolean;
  roomCode: string | null;
  onResume: () => void;
  onRestart: () => void;
  onExitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  simulatorMode,
  onToggleSimulatorMode,
  showDebugBoxes,
  onToggleDebugBoxes,
  muted,
  onToggleMute,
  deshiVoiceEnabled,
  onToggleDeshiVoice,
  isMultiplayer,
  roomCode,
  onResume,
  onRestart,
  onExitToTitle,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Match Settings and Pause"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-5"
    >
      <div className="max-w-md w-full bg-[#12161B] border border-white/15 rounded-md p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <p className="font-display text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-400">
              MAAR SHALARE · <span className="font-bangla tracking-normal">মার শালারে</span>
            </p>
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white leading-tight">
              Tactical Settings
            </h2>
            <p className="text-xs text-slate-400 font-mono-num">
              {isMultiplayer && roomCode ? `Multiplayer Room ${roomCode}` : 'Solo Practice Mode'}
            </p>
          </div>
          <Sliders className="w-5 h-5 text-amber-400" aria-hidden="true" />
        </div>

        {/* Settings Toggles */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 py-1">
            <div>
              <div className="text-sm font-semibold text-white">Test / Simulator Mode</div>
              <div className="text-xs text-slate-400">
                Show virtual GPS D-pad &amp; 360° compass slider
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={simulatorMode}
              aria-label="Toggle Simulator Mode"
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

          <div className="flex items-center justify-between gap-3 py-1 border-t border-white/10 pt-3">
            <div>
              <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-emerald-400" />
                <span>AI Person Mask Overlay</span>
              </div>
              <div className="text-xs text-slate-400">
                Show live MediaPipe person mask &amp; 5×5 center check
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showDebugBoxes}
              aria-label="Toggle AI Debug Boxes"
              onClick={onToggleDebugBoxes}
              className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer ${
                showDebugBoxes ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  showDebugBoxes ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 py-1 border-t border-white/10 pt-3">
            <div>
              <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                {muted ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-400" />
                )}
                <span>Synthesized Combat Audio</span>
              </div>
              <div className="text-xs text-slate-400">
                Gunshots, punchy firing beat, reloads, and zone pulse
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!muted}
              aria-label="Toggle Combat Audio"
              onClick={onToggleMute}
              className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer ${
                !muted ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  !muted ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 py-1 border-t border-white/10 pt-3">
            <div>
              <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                <MessageSquareQuote className="w-4 h-4 text-amber-400" />
                <span>Deshi Voice Lines</span>
              </div>
              <div className="text-xs text-slate-400">
                Bangladeshi female combat callouts (<span className="font-bangla text-amber-300/90">মার শালারে!</span>)
              </div>
            </div>
            <button
              type="button"
              role="switch"
              data-testid="deshi-voice-toggle"
              aria-checked={deshiVoiceEnabled}
              aria-label="Toggle Deshi Voice Lines"
              onClick={onToggleDeshiVoice}
              className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer ${
                deshiVoiceEnabled ? 'bg-amber-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  deshiVoiceEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[48px] px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-lg font-extrabold tracking-wider uppercase rounded flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Match</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            {!isMultiplayer && (
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[44px] px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-white/15 rounded text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExitToTitle}
              className={`${
                isMultiplayer ? 'col-span-2' : ''
              } min-h-[44px] px-3 py-2 bg-slate-800 hover:bg-red-950/80 text-slate-200 hover:text-red-200 border border-white/15 rounded text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer`}
            >
              <Home className="w-4 h-4" />
              <span>Leave Match</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
