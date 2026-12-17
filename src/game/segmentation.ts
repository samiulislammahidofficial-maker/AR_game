export interface SegmentationHitResult {
  hit: boolean;
  centerIsPerson: boolean;
  personPixels: number;
  totalPixels: number;
  coverageRatio: number;
  /** True when the crosshair missed the person but a person mask pixel sits immediately adjacent (e.g. peeking behind cover). */
  nearPersonEdge: boolean;
}

/**
 * Determine which category index represents "person" from MediaPipe's segmenter.getLabels().
 * Supports both ['background', 'selfie'] -> 1 and ['selfie', 'background'] -> 0 variants.
 */
export function resolvePersonClassIndex(labels: string[]): number {
  const normalized = labels.map((l) => l.trim().toLowerCase());
  const explicitPersonIdx = normalized.findIndex((l) =>
    /person|selfie|foreground|human/.test(l),
  );
  if (explicitPersonIdx >= 0) return explicitPersonIdx;

  const bgIdx = normalized.findIndex((l) => /background/.test(l));
  if (bgIdx === 0) return 1;
  if (bgIdx === 1) return 0;

  // Standard MediaPipe selfie_segmenter default: 0 = background, 1 = person
  return 1;
}

/**
 * Evaluate the exact center pixel and a tiny 5x5 pixel window (halfWindow = 2)
 * of a MediaPipe categoryMask (Uint8Array).
 *
 * A HIT is registered ONLY if:
 *  1) The exact center pixel belongs to the person mask, AND
 *  2) The 5x5 pixel neighborhood meets minCoverageRatio (default 0.56 = 14/25 pixels).
 *
 * If the center pixel is on a wall, sofa, or cover—even right next to a peeking person—
 * this returns hit: false so the game registers a MISS + "COVER HIT" spark effect.
 */
export function evaluateCrosshairCategoryMask(
  mask: Uint8Array,
  width: number,
  height: number,
  personClassIndex: number = 1,
  halfWindow: number = 2,
  minCoverageRatio: number = 0.56,
): SegmentationHitResult {
  if (width <= 0 || height <= 0 || mask.length < width * height) {
    return {
      hit: false,
      centerIsPerson: false,
      personPixels: 0,
      totalPixels: 0,
      coverageRatio: 0,
      nearPersonEdge: false,
    };
  }

  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const centerIsPerson = mask[cy * width + cx] === personClassIndex;

  let personPixels = 0;
  let totalPixels = 0;

  const yMin = Math.max(0, cy - halfWindow);
  const yMax = Math.min(height - 1, cy + halfWindow);
  const xMin = Math.max(0, cx - halfWindow);
  const xMax = Math.min(width - 1, cx + halfWindow);

  for (let y = yMin; y <= yMax; y++) {
    const rowOffset = y * width;
    for (let x = xMin; x <= xMax; x++) {
      totalPixels += 1;
      if (mask[rowOffset + x] === personClassIndex) {
        personPixels += 1;
      }
    }
  }

  const coverageRatio = totalPixels > 0 ? personPixels / totalPixels : 0;
  const hit = centerIsPerson && coverageRatio >= minCoverageRatio;
  const nearPersonEdge = !hit && personPixels > 0;

  return {
    hit,
    centerIsPerson,
    personPixels,
    totalPixels,
    coverageRatio,
    nearPersonEdge,
  };
}

/**
 * Evaluate the exact center pixel and tiny 5x5 pixel neighborhood of a float confidence mask.
 */
export function evaluateCrosshairConfidenceMask(
  mask: Float32Array,
  width: number,
  height: number,
  confidenceThreshold: number = 0.55,
  halfWindow: number = 2,
  minCoverageRatio: number = 0.56,
): SegmentationHitResult {
  if (width <= 0 || height <= 0 || mask.length < width * height) {
    return {
      hit: false,
      centerIsPerson: false,
      personPixels: 0,
      totalPixels: 0,
      coverageRatio: 0,
      nearPersonEdge: false,
    };
  }

  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const centerIsPerson = mask[cy * width + cx] >= confidenceThreshold;

  let personPixels = 0;
  let totalPixels = 0;

  const yMin = Math.max(0, cy - halfWindow);
  const yMax = Math.min(height - 1, cy + halfWindow);
  const xMin = Math.max(0, cx - halfWindow);
  const xMax = Math.min(width - 1, cx + halfWindow);

  for (let y = yMin; y <= yMax; y++) {
    const rowOffset = y * width;
    for (let x = xMin; x <= xMax; x++) {
      totalPixels += 1;
      if (mask[rowOffset + x] >= confidenceThreshold) {
        personPixels += 1;
      }
    }
  }

  const coverageRatio = totalPixels > 0 ? personPixels / totalPixels : 0;
  const hit = centerIsPerson && coverageRatio >= minCoverageRatio;
  const nearPersonEdge = !hit && personPixels > 0;

  return {
    hit,
    centerIsPerson,
    personPixels,
    totalPixels,
    coverageRatio,
    nearPersonEdge,
  };
}
