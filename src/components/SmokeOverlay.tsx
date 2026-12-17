import React from 'react';

interface SmokeOverlayProps {
  smokeId: number;
}

/**
 * Brief translucent tactical smoke cloud screen effect triggered when throwing a Smoke Grenade.
 * Uses compositor-only opacity/transform animations with pointer-events disabled.
 */
export const SmokeOverlay: React.FC<SmokeOverlayProps> = ({ smokeId }) => {
  if (smokeId <= 0) return null;

  return (
    <div
      key={`smoke-cloud-${smokeId}`}
      data-testid="smoke-overlay"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-15 overflow-hidden animate-smoke-screen"
    >
      {/* Main volumetric smoke haze */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 62%, rgba(203, 213, 225, 0.72) 0%, rgba(148, 163, 184, 0.56) 44%, rgba(100, 116, 139, 0.36) 76%, rgba(71, 85, 105, 0.16) 100%)',
        }}
      />
      {/* Left drifting plume */}
      <div
        className="absolute -left-[18%] -bottom-[18%] w-[90vw] h-[90vh] animate-smoke-plume-left"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(226, 232, 240, 0.62) 0%, rgba(148, 163, 184, 0.32) 38%, rgba(148, 163, 184, 0) 68%)',
        }}
      />
      {/* Right drifting plume */}
      <div
        className="absolute -right-[18%] -bottom-[16%] w-[92vw] h-[92vh] animate-smoke-plume-right"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(226, 232, 240, 0.58) 0%, rgba(148, 163, 184, 0.3) 36%, rgba(148, 163, 184, 0) 68%)',
        }}
      />
    </div>
  );
};
