import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCrosshairCategoryMask,
  evaluateCrosshairConfidenceMask,
  resolvePersonClassIndex,
} from './segmentation';

test('resolvePersonClassIndex detects person class regardless of label ordering', () => {
  assert.equal(resolvePersonClassIndex(['background', 'selfie']), 1);
  assert.equal(resolvePersonClassIndex(['selfie', 'background']), 0);
  assert.equal(resolvePersonClassIndex(['background', 'person']), 1);
  assert.equal(resolvePersonClassIndex(['person', 'background']), 0);
  assert.equal(resolvePersonClassIndex([]), 1);
});

test('evaluateCrosshairCategoryMask registers HIT when exact center + 5x5 window are person mask', () => {
  const w = 20;
  const h = 20;
  const mask = new Uint8Array(w * h); // 0 = background/cover

  // Fill a 7x7 person region centered around (10, 10)
  for (let y = 7; y <= 13; y++) {
    for (let x = 7; x <= 13; x++) {
      mask[y * w + x] = 1;
    }
  }

  const res = evaluateCrosshairCategoryMask(mask, w, h, 1);
  assert.equal(res.hit, true);
  assert.equal(res.centerIsPerson, true);
  assert.equal(res.totalPixels, 25);
  assert.equal(res.personPixels, 25);
  assert.equal(res.coverageRatio, 1);
});

test('evaluateCrosshairCategoryMask registers MISS (cover hit) when pointing at cover right next to a peeking person', () => {
  const w = 20;
  const h = 20;
  const mask = new Uint8Array(w * h); // 0 = sofa/wall cover

  // Person is peeking immediately to the right of the center pixel (x >= 11),
  // while exact center pixel (10, 10) is on the wall/cover!
  for (let y = 5; y <= 15; y++) {
    for (let x = 11; x <= 18; x++) {
      mask[y * w + x] = 1;
    }
  }

  const res = evaluateCrosshairCategoryMask(mask, w, h, 1);
  assert.equal(res.centerIsPerson, false);
  assert.equal(res.hit, false);
  assert.equal(res.nearPersonEdge, true);
  assert.ok(res.personPixels > 0, 'Peeking person pixels were adjacent in 5x5 window');
});

test('evaluateCrosshairCategoryMask rejects single-pixel noise on cover', () => {
  const w = 20;
  const h = 20;
  const mask = new Uint8Array(w * h);
  mask[10 * w + 10] = 1; // Only 1 noisy pixel at center, surrounded by cover

  const res = evaluateCrosshairCategoryMask(mask, w, h, 1);
  assert.equal(res.centerIsPerson, true);
  assert.equal(res.hit, false);
  assert.equal(res.personPixels, 1);
});

test('evaluateCrosshairConfidenceMask evaluates float confidence values accurately', () => {
  const w = 20;
  const h = 20;
  const conf = new Float32Array(w * h).fill(0.1);

  for (let y = 8; y <= 12; y++) {
    for (let x = 8; x <= 12; x++) {
      conf[y * w + x] = 0.92;
    }
  }

  const hit = evaluateCrosshairConfidenceMask(conf, w, h, 0.55);
  assert.equal(hit.hit, true);

  // Set exact center pixel to cover (0.2)
  conf[10 * w + 10] = 0.2;
  const coverMiss = evaluateCrosshairConfidenceMask(conf, w, h, 0.55);
  assert.equal(coverMiss.hit, false);
  assert.equal(coverMiss.centerIsPerson, false);
  assert.equal(coverMiss.nearPersonEdge, true);
});
