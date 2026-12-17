import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Compass } from 'lucide-react';
import { getCardinalDirection, normalizeAngleDegrees } from '../game/geo';

interface SimulatorControlsProps {
  headingDeg: number;
  onHeadingChange: (deg: number) => void;
  onStepDirection: (bearingDeg: number) => void;
}

export const SimulatorControls: React.FC<SimulatorControlsProps> = ({
  headingDeg,
  onHeadingChange,
  onStepDirection,
}) => {
  const roundedHeading = Math.round(normalizeAngleDegrees(headingDeg)) % 360;
  const cardinal = getCardinalDirection(roundedHeading);

  return (
    <div
      data-testid="simulator-controls"
      className="pointer-events-auto fixed top-[264px] right-2 sm:top-[164px] sm:right-3 z-30 flex flex-col gap-1.5 sm:gap-2 bg-black/75 border border-amber-400/40 rounded-md p-2 sm:p-2.5 w-[148px] sm:w-[206px]"
    >
      <div className="flex items-center justify-between text-[10px] font-mono-num text-amber-300 uppercase tracking-wider">
        <span className="font-bold">Simulator Controls</span>
        <span>WASD</span>
      </div>

      {/* On-screen GPS Walk D-Pad */}
      <div className="grid grid-cols-3 gap-1 w-[132px] mx-auto">
        <div />
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onStepDirection(0);
          }}
          aria-label="Walk North"
          className="min-w-[40px] min-h-[40px] rounded bg-slate-800/90 hover:bg-amber-500 hover:text-slate-950 active:scale-95 text-white border border-white/20 flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
          <span className="text-[9px] font-mono-num leading-none">N</span>
        </button>
        <div />

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onStepDirection(270);
          }}
          aria-label="Walk West"
          className="min-w-[40px] min-h-[40px] rounded bg-slate-800/90 hover:bg-amber-500 hover:text-slate-950 active:scale-95 text-white border border-white/20 flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-[9px] font-mono-num leading-none">W</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onStepDirection(180);
          }}
          aria-label="Walk South"
          className="min-w-[40px] min-h-[40px] rounded bg-slate-800/90 hover:bg-amber-500 hover:text-slate-950 active:scale-95 text-white border border-white/20 flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowDown className="w-4 h-4" />
          <span className="text-[9px] font-mono-num leading-none">S</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onStepDirection(90);
          }}
          aria-label="Walk East"
          className="min-w-[40px] min-h-[40px] rounded bg-slate-800/90 hover:bg-amber-500 hover:text-slate-950 active:scale-95 text-white border border-white/20 flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span className="text-[9px] font-mono-num leading-none">E</span>
        </button>
      </div>

      {/* Horizontal Compass Heading Slider (0 - 360 deg) */}
      <div className="pt-1 border-t border-white/10">
        <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-200 mb-1">
          <label htmlFor="sim-compass-slider" className="flex items-center gap-1">
            <Compass className="w-3 h-3 text-amber-400" />
            <span>Heading</span>
          </label>
          <span className="font-bold text-amber-300">
            {roundedHeading}° {cardinal}
          </span>
        </div>
        <input
          id="sim-compass-slider"
          type="range"
          min={0}
          max={359}
          step={1}
          value={roundedHeading}
          onChange={(e) => onHeadingChange(Number(e.target.value))}
          aria-label="Simulator compass heading degrees"
          className="w-full accent-amber-400 cursor-pointer h-2"
        />
      </div>
    </div>
  );
};
