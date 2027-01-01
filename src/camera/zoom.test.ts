import assert from 'node:assert/strict';
import test from 'node:test';
import { ZOOM_PRESETS, cropPixels, cropRectFor, hardwareZoom, nearestPreset } from './zoom';
import type { ImagePixels } from '../develop/types';

function grid(w: number, h: number): ImagePixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // encode the coordinates so a crop can be checked exactly
      data[i] = x;
      data[i + 1] = y;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

test('the crop rectangle is centred and shrinks by the factor', () => {
  for (const f of ZOOM_PRESETS) {
    const r = cropRectFor(f);
    assert.ok(Math.abs(r.w - 1 / f) < 1e-9, `width wrong at ${f}x`);
    assert.ok(Math.abs(r.x - (1 - 1 / f) / 2) < 1e-9, `not centred at ${f}x`);
    assert.equal(r.w, r.h);
  }
  // 1x keeps everything
  assert.deepEqual(cropRectFor(1), { x: 0, y: 0, w: 1, h: 1 });
});

test('silly factors cannot escape the frame', () => {
  assert.deepEqual(cropRectFor(0), { x: 0, y: 0, w: 1, h: 1 });
  assert.deepEqual(cropRectFor(-3), { x: 0, y: 0, w: 1, h: 1 });
  assert.deepEqual(cropRectFor(NaN), { x: 0, y: 0, w: 1, h: 1 });
  const r = cropRectFor(1000);
  assert.ok(r.w > 0 && r.x >= 0 && r.x + r.w <= 1);
});

test('cropping keeps the middle of the photo, not a corner', () => {
  // coordinates are stored in the pixels, so kept below 255 to survive 8-bit clamping
  const src = grid(200, 160);
  const out = cropPixels(src, 2);
  assert.equal(out.width, 100);
  assert.equal(out.height, 80);
  const px = (x: number, y: number) => {
    const i = (y * out.width + x) * 4;
    return { r: out.data[i], g: out.data[i + 1] };
  };
  // a 2x centre crop of 200x160 starts at (50, 40)
  assert.deepEqual(px(0, 0), { r: 50, g: 40 });
  assert.deepEqual(px(99, 79), { r: 149, g: 119 });
  // the centre of the crop is the centre of the original
  assert.deepEqual(px(50, 40), { r: 100, g: 80 });
});

test('a 1x crop is the identity, so nothing is re-encoded for nothing', () => {
  const src = grid(64, 48);
  assert.equal(cropPixels(src, 1), src);
});

test('zooming 5x still leaves a usable photo', () => {
  const sensor = grid(4032, 3024);
  const out = cropPixels(sensor, 5);
  assert.equal(out.width, Math.round(4032 / 5));
  assert.equal(out.height, Math.round(3024 / 5));
  assert.ok(out.width > 700, 'a 5x crop of a 12MP frame must stay above 700px');
});

test('a suggested zoom snaps to a pill that exists', () => {
  assert.equal(nearestPreset(1), 1);
  assert.equal(nearestPreset(1.6), 2);
  assert.equal(nearestPreset(2.4), 2);
  assert.equal(nearestPreset(2.6), 3);
  assert.equal(nearestPreset(4.4), 5);
  assert.equal(nearestPreset(12), 5);
  assert.equal(nearestPreset(NaN), 1);
  assert.equal(nearestPreset(0.4), 1);
});

test('the hardware hint is a 0..1 fraction, never a factor', () => {
  assert.equal(hardwareZoom(1), 0);
  assert.equal(hardwareZoom(5), Math.min(1, 4 / 7));
  assert.equal(hardwareZoom(100), 1);
  assert.equal(hardwareZoom(NaN), 0);
  for (const f of ZOOM_PRESETS) {
    const v = hardwareZoom(f);
    assert.ok(v >= 0 && v <= 1, `fraction out of range at ${f}x: ${v}`);
  }
});
