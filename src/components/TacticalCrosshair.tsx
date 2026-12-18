import React, { useEffect, useRef } from 'react';
import type { SegmentationDebugMask } from '../hooks/useCameraAndAI';

interface TacticalCrosshairProps {
  lockedOnTarget: boolean;
  scoped: boolean;
  muzzleFlashId: number;
  hitMarkerId: number;
  hitIsElimination: boolean;
  coverHitId: number;
  showDebugMask: boolean;
  debugMask: SegmentationDebugMask | null;
}

export const TacticalCrosshair: React.FC<TacticalCrosshairProps> = ({
  lockedOnTarget,
  scoped,
  muzzleFlashId,
  hitMarkerId,
  hitIsElimination,
  coverHitId,
  showDebugMask,
  debugMask,
}) => {
  const reticleColor = lockedOnTarget ? '#EF4444' : '#F8FAFC';
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render live MediaPipe person segmentation mask onto the debug canvas when toggled ON
  useEffect(() => {
    const canvas = maskCanvasRef.current;
    if (!canvas || !showDebugMask || !debugMask) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height, data, personClassIndex } = debugMask;
    if (width <= 0 || height <= 0) return;

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const imageData = ctx.createImageData(width, height);
    const pixels = imageData.data;

    for (let i = 0; i < width * height; i++) {
      const p = i * 4;
      if (data[i] === personClassIndex) {
        // Person mask highlighted in crisp semi-transparent crimson-red
        pixels[p] = 239;
        pixels[p + 1] = 68;
        pixels[p + 2] = 68;
        pixels[p + 3] = 110;
      } else {
        // Cover / background stays transparent so the real camera feed shines through
        pixels[p] = 0;
        pixels[p + 1] = 0;
        pixels[p + 2] = 0;
        pixels[p + 3] = 0;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }, [showDebugMask, debugMask]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Live MediaPipe Person Segmentation Mask Overlay (toggled in settings / AI button) */}
      {showDebugMask && debugMask && (
        <canvas
          ref={maskCanvasRef}
          aria-hidden="true"
          className="fixed inset-0 w-full h-full object-cover"
          style={{
            transform: scoped ? 'scale(2)' : 'scale(1)',
            transformOrigin: 'center center',
          }}
        />
      )}

      {/* 2x Scope Vignette Ring */}
      {scoped && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at center, transparent 34%, rgba(5, 8, 12, 0.72) 56%, rgba(5, 8, 12, 0.94) 100%)',
          }}
        >
          <div className="w-[min(74vw,74vh)] h-[min(74vw,74vh)] rounded-full border border-white/25 relative">
            <div className="absolute top-1/2 left-0 right-0 h-px bg-white/20" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/20" />
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 font-mono-num text-[11px] font-bold text-amber-400 hud-text-shadow">
              2X OPTICAL
            </span>
          </div>
        </div>
      )}

      {/* Center Dynamic Tactical Crosshair */}
      <div
        data-testid="tactical-crosshair"
        data-locked={lockedOnTarget ? 'true' : 'false'}
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        <svg
          width={scoped ? 84 : 58}
          height={scoped ? 84 : 58}
          viewBox="0 0 64 64"
          className="transition-transform duration-100"
          style={{ transform: lockedOnTarget ? 'scale(1.08)' : 'scale(1)' }}
        >
          {/* Outer dark outline for outdoor legibility */}
          <g stroke="#000000" strokeOpacity="0.85" strokeWidth="4" strokeLinecap="square">
            <line x1="32" y1="6" x2="32" y2="21" />
            <line x1="32" y1="43" x2="32" y2="58" />
            <line x1="6" y1="32" x2="21" y2="32" />
            <line x1="43" y1="32" x2="58" y2="32" />
          </g>
          {/* Inner reticle lines */}
          <g stroke={reticleColor} strokeWidth="2" strokeLinecap="square">
            <line x1="32" y1="6" x2="32" y2="21" />
            <line x1="32" y1="43" x2="32" y2="58" />
            <line x1="6" y1="32" x2="21" y2="32" />
            <line x1="43" y1="32" x2="58" y2="32" />
          </g>
          {/* Exact center pixel + 5x5 sampling kernel frame when AI Mask Debug is active */}
          {showDebugMask && (
            <rect
              x="27"
              y="27"
              width="10"
              height="10"
              fill="none"
              stroke={lockedOnTarget ? '#EF4444' : '#34D399'}
              strokeWidth="1.2"
              strokeDasharray="2 1"
            />
          )}
          {/* Center dot */}
          <circle cx="32" cy="32" r="2.2" fill={reticleColor} stroke="#000000" strokeWidth="1" />
          {lockedOnTarget && (
            <circle
              cx="32"
              cy="32"
              r="14"
              fill="none"
              stroke="#EF4444"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}
        </svg>

        {lockedOnTarget && (
          <div className="mt-1 text-center font-mono-num text-[10px] font-bold tracking-widest text-red-400 uppercase hud-text-shadow">
            MASK LOCK
          </div>
        )}
      </div>

      {/* Muzzle Flash Burst */}
      {muzzleFlashId > 0 && (
        <div
          key={`muzzle-${muzzleFlashId}`}
          aria-hidden="true"
          className="fixed left-1/2 top-1/2 w-28 h-28 rounded-full animate-muzzle-burst"
          style={{
            background:
              'radial-gradient(circle, rgba(255,244,196,0.92) 0%, rgba(251,146,60,0.55) 45%, rgba(251,146,60,0) 75%)',
          }}
        />
      )}

      {/* Confirmed Person Mask Hit-Marker "X" + Brighter Glowing Red Radial Shockwave Burst */}
      {hitMarkerId > 0 && (
        <>
          {/* Ultra-Bright Glowing Red Radial Shockwave Bloom */}
          <div
            key={`hit-burst-${hitMarkerId}`}
            data-testid="hit-radial-burst"
            aria-hidden="true"
            className="fixed left-1/2 top-1/2 w-52 h-52 rounded-full animate-hitmarker-burst"
            style={{
              background: hitIsElimination
                ? 'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(254,240,138,0.98) 18%, rgba(255,56,56,0.94) 38%, rgba(220,38,38,0.56) 62%, rgba(220,38,38,0) 80%)'
                : 'radial-gradient(circle, rgba(255,255,255,0.98) 0%, rgba(254,180,180,0.96) 18%, rgba(255,40,40,0.94) 38%, rgba(220,38,38,0.56) 62%, rgba(220,38,38,0) 80%)',
              mixBlendMode: 'screen',
            }}
          />

          {/* Outer Expanding Glowing Crimson Shockwave Ring */}
          <div
            key={`hit-ring-${hitMarkerId}`}
            data-testid="hit-shockwave-outer"
            aria-hidden="true"
            className="fixed left-1/2 top-1/2 w-24 h-24 rounded-full border-[3px] border-red-300 animate-hitmarker-ring"
            style={{
              boxShadow: hitIsElimination
                ? '0 0 36px rgba(251, 191, 36, 1), 0 0 18px rgba(255, 42, 42, 1), inset 0 0 18px rgba(255, 80, 80, 0.95)'
                : '0 0 38px rgba(255, 36, 36, 1), 0 0 16px rgba(254, 150, 150, 1), inset 0 0 18px rgba(255, 64, 64, 0.95)',
            }}
          />

          {/* Secondary Staggered Inner Shockwave Ripple */}
          <div
            key={`hit-ring-inner-${hitMarkerId}`}
            data-testid="hit-shockwave-inner"
            aria-hidden="true"
            className="fixed left-1/2 top-1/2 w-16 h-16 rounded-full border-2 border-white/95 animate-hitmarker-ring-inner"
            style={{
              boxShadow: hitIsElimination
                ? '0 0 24px rgba(254, 240, 138, 0.98), 0 0 14px rgba(239, 68, 68, 0.95)'
                : '0 0 26px rgba(255, 68, 68, 1), inset 0 0 12px rgba(255, 255, 255, 0.85)',
            }}
          />

          {/* Crisp Blazing "X" + 12-Ray Radial Shockwave Starburst */}
          <div
            key={`hit-${hitMarkerId}`}
            data-testid="hit-marker"
            className="fixed left-1/2 top-1/2 animate-hitmarker"
          >
            <svg
              width="96"
              height="96"
              viewBox="0 0 96 96"
              style={{
                filter: hitIsElimination
                  ? 'drop-shadow(0 0 6px rgba(255, 255, 255, 0.98)) drop-shadow(0 0 14px rgba(251, 191, 36, 1)) drop-shadow(0 0 26px rgba(239, 68, 68, 0.98))'
                  : 'drop-shadow(0 0 6px rgba(255, 210, 210, 0.98)) drop-shadow(0 0 14px rgba(255, 38, 38, 1)) drop-shadow(0 0 28px rgba(220, 38, 38, 0.98))',
              }}
            >
              {/* Outer 8-point bright crimson radial shockwave spikes */}
              <g stroke="#FECACA" strokeOpacity="0.96" strokeWidth="2.2" strokeLinecap="round">
                <line x1="48" y1="4" x2="48" y2="17" />
                <line x1="48" y1="79" x2="48" y2="92" />
                <line x1="4" y1="48" x2="17" y2="48" />
                <line x1="79" y1="48" x2="92" y2="48" />
                <line x1="13" y1="13" x2="21" y2="21" />
                <line x1="83" y1="13" x2="75" y2="21" />
                <line x1="13" y1="83" x2="21" y2="75" />
                <line x1="83" y1="83" x2="75" y2="75" />
              </g>
              {/* Primary X hit-marker arms (glowing crimson/amber outer) */}
              <g
                stroke={hitIsElimination ? '#FBBF24' : '#FF2E2E'}
                strokeWidth={hitIsElimination ? '5' : '4.5'}
                strokeLinecap="round"
              >
                <line x1="22" y1="22" x2="37" y2="37" />
                <line x1="74" y1="22" x2="59" y2="37" />
                <line x1="22" y1="74" x2="37" y2="59" />
                <line x1="74" y1="74" x2="59" y2="59" />
              </g>
              {/* White-hot inner core highlights on X arms */}
              <g stroke="#FFF1F2" strokeOpacity="0.95" strokeWidth="1.6" strokeLinecap="round">
                <line x1="24" y1="24" x2="36" y2="36" />
                <line x1="72" y1="24" x2="60" y2="36" />
                <line x1="24" y1="72" x2="36" y2="60" />
                <line x1="72" y1="72" x2="60" y2="60" />
              </g>
            </svg>
          </div>
        </>
      )}

      {/* Brief "COVER HIT" Spark Effect when crosshair hits wall/sofa/cover instead of person mask */}
      {coverHitId > 0 && (
        <div
          key={`cover-${coverHitId}`}
          data-testid="cover-hit-spark"
          className="fixed left-1/2 top-1/2 animate-cover-spark flex flex-col items-center"
        >
          <svg width="78" height="78" viewBox="0 0 78 78" aria-hidden="true">
            {/* Concrete / metal impact spark rays */}
            <g stroke="#FDBA74" strokeWidth="2.4" strokeLinecap="round">
              <line x1="39" y1="39" x2="18" y2="20" />
              <line x1="39" y1="39" x2="62" y2="18" />
              <line x1="39" y1="39" x2="14" y2="45" />
              <line x1="39" y1="39" x2="65" y2="49" />
              <line x1="39" y1="39" x2="28" y2="63" />
              <line x1="39" y1="39" x2="54" y2="61" />
            </g>
            {/* Bright spark core */}
            <circle cx="39" cy="39" r="5" fill="#FFFBEB" />
            <circle cx="39" cy="39" r="10" fill="#F97316" fillOpacity="0.45" />
          </svg>
          <span className="-mt-2 px-2 py-0.5 bg-black/85 border border-orange-400/80 text-orange-300 font-display text-xs font-extrabold tracking-widest uppercase rounded-xs hud-text-shadow whitespace-nowrap">
            COVER HIT
          </span>
        </div>
      )}
    </div>
  );
};
