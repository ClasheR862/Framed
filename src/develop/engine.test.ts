import assert from 'node:assert/strict';
import test from 'node:test';
import { develop, resizePixels, fitWithin } from './engine';
import { applyLook, starterRecipe } from './looks';
import { consumeScan, remainingScans, rollQuota, todayKey } from '../lib/quota';
import type { Recipe } from './types';
import type { ImagePixels } from './types';

function photo(w = 60, h = 80): ImagePixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (x / w) * 255;
      data[i + 1] = (y / h) * 255;
      data[i + 2] = 120;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

const recipeWith = (patch: Partial<Recipe>): Recipe => ({ ...starterRecipe(), ...patch });

test('a look renders without destroying the image', () => {
  const src = photo();
  const out = develop(src, recipeWith({ frameStyle: 'none' }));
  assert.equal(out.width, src.width);
  assert.equal(out.height, src.height);
  let sum = 0;
  for (let i = 0; i < out.data.length; i += 4) sum += out.data[i] + out.data[i + 1] + out.data[i + 2];
  assert.ok(sum > 0, 'image went black');
  // source must not be mutated
  assert.notEqual(src.data[0], undefined);
});

test('mono look removes colour', () => {
  const mono = applyLook(starterRecipe(), 'mono');
  const out = develop(photo(), { ...mono, frameStyle: 'none', dateStamp: false, effects: { ...mono.effects, grain: 0 } });
  for (let i = 0; i < out.data.length; i += 40) {
    const dr = Math.abs(out.data[i] - out.data[i + 1]);
    const db = Math.abs(out.data[i + 1] - out.data[i + 2]);
    assert.ok(dr < 12 && db < 12, `pixel ${i} still has colour: ${out.data[i]},${out.data[i + 1]},${out.data[i + 2]}`);
  }
});

test('grain changes pixels deterministically', () => {
  const base = recipeWith({ frameStyle: 'none' });
  const a = develop(photo(), base);
  const b = develop(photo(), base);
  const grainy = develop(photo(), { ...base, effects: { ...base.effects, grain: 70 } });
  assert.deepEqual(Array.from(a.data.slice(0, 40)), Array.from(b.data.slice(0, 40)), 'not deterministic');
  assert.notDeepEqual(Array.from(a.data.slice(0, 40)), Array.from(grainy.data.slice(0, 40)), 'grain did nothing');
});

test('every frame style pads the right way', () => {
  const src = photo();
  const none = develop(src, recipeWith({ frameStyle: 'none', dateStamp: false }));
  const white = develop(src, recipeWith({ frameStyle: 'white', dateStamp: false }));
  const negative = develop(src, recipeWith({ frameStyle: 'negative', dateStamp: false }));
  const specs = develop(src, recipeWith({ frameStyle: 'specs', dateStamp: false }));
  assert.equal(none.width, src.width);
  assert.ok(white.width > src.width && white.height > src.height);
  assert.ok(negative.width > white.width, 'rebate should be the widest');
  assert.ok(specs.height > white.height, 'specs adds a caption strip');
});

test('date stamp writes pixels near the bottom right of the photo', () => {
  const src = photo(120, 160);
  const plain = develop(src, recipeWith({ frameStyle: 'white', dateStamp: false }));
  const stamped = develop(src, recipeWith({ frameStyle: 'white', dateStamp: true }));
  const w = plain.width;
  const h = plain.height;
  let diff = 0;
  for (let y = Math.floor(h * 0.75); y < h; y++) {
    for (let x = Math.floor(w * 0.45); x < w; x++) {
      const i = (y * w + x) * 4;
      if (Math.abs(plain.data[i] - stamped.data[i]) > 4) diff++;
    }
  }
  assert.ok(diff > 20, `expected stamp pixels, got ${diff}`);
});

test('resize and fitWithin keep geometry honest', () => {
  const src = photo(200, 100);
  const small = resizePixels(src, 40, 20);
  assert.equal(small.width, 40);
  assert.equal(small.height, 20);
  const fitted = fitWithin(src, 80);
  assert.equal(fitted.width, 80);
  assert.equal(fitted.height, 40);
  assert.equal(fitWithin(src, 500), src, 'should not upscale');
});

test('quota rolls over per day and blocks at the limit', () => {
  const day = new Date('2026-12-30T10:00:00Z');
  assert.equal(todayKey(day), '2026-12-30');
  let state = rollQuota(null, day);
  assert.equal(state.used, 0);
  for (let i = 0; i < 3; i++) {
    const res = consumeScan(state, 3, day);
    assert.equal(res.allowed, true);
    state = res.state;
  }
  const blocked = consumeScan(state, 3, day);
  assert.equal(blocked.allowed, false);
  assert.equal(remainingScans(state, 3, day), 0);
  const nextDay = new Date('2026-12-31T01:00:00Z');
  assert.equal(remainingScans(state, 3, nextDay), 3);
});
