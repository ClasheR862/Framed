import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASSUMED_SUBJECT_HEIGHT_M,
  distanceFromHeight,
  formatDistance,
  heightFromDistance,
  speakableGap,
} from './optics';
import { computeGuidance } from './guidance';
import type { TargetFrame } from './types';

/* ------------------------------------------------------------------ physics */

test('distance and apparent size are inverses', () => {
  for (const h of [0.1, 0.25, 0.5, 0.75, 0.95]) {
    const d = distanceFromHeight(h);
    assert.ok(d !== null, `no distance for h=${h}`);
    const back = heightFromDistance(d!);
    assert.ok(back !== null);
    assert.ok(Math.abs(back! - h) < 1e-6, `round trip drifted: ${h} -> ${d} -> ${back}`);
  }
});

test('an adult filling half the frame is about 3.6 m away', () => {
  // 1.7 m at half the frame height, 50° vertical field of view
  const d = distanceFromHeight(0.5);
  assert.ok(d !== null);
  assert.ok(d! > 3.4 && d! < 3.9, `expected ~3.6 m, got ${d}`);
});

test('zooming in makes the subject read as closer at the same apparent size', () => {
  const wide = distanceFromHeight(0.4, { zoom: 1 });
  const zoomed = distanceFromHeight(0.4, { zoom: 2 });
  assert.ok(wide !== null && zoomed !== null);
  assert.ok(zoomed! > wide! * 1.9, 'a 2x zoom should roughly double the implied distance');
});

test('nonsense in, nothing out', () => {
  assert.equal(distanceFromHeight(0), null);
  assert.equal(distanceFromHeight(0.01), null, 'a 1% box cannot be trusted');
  assert.equal(distanceFromHeight(NaN), null);
  assert.equal(distanceFromHeight(0.4, { zoom: 0 }), null);
  assert.equal(heightFromDistance(0), null);
  assert.equal(heightFromDistance(-3), null);
});

test('estimates are clamped to what a phone can actually see', () => {
  const veryClose = distanceFromHeight(1);
  const veryFar = distanceFromHeight(0.06);
  assert.ok(veryClose !== null && veryFar !== null);
  assert.ok(veryClose! >= 0.3, 'nothing is closer than 30 cm to the lens');
  assert.ok(veryFar! <= 40);
});

/* ------------------------------------------------------------------- copy */

test('distances are written the way people say them', () => {
  assert.equal(formatDistance(0.8), '80 cm');
  assert.equal(formatDistance(2.44), '2.4 m');
  assert.equal(formatDistance(12.4), '12 m');
  assert.equal(formatDistance(0), '');
  assert.equal(formatDistance(NaN), '');
});

test('we only quote a distance we could be right about', () => {
  assert.equal(speakableGap(1.2), '1.2 m');
  assert.equal(speakableGap(0.1), null, 'too small to say aloud');
  assert.equal(speakableGap(14), null, 'beyond the assumption');
  assert.equal(speakableGap(NaN), null);
  assert.ok(ASSUMED_SUBJECT_HEIGHT_M > 1.6 && ASSUMED_SUBJECT_HEIGHT_M < 1.9);
});

/* ------------------------------------------------------- into the guidance */

const target: TargetFrame = {
  frame: { x: 0.25, y: 0.15, w: 0.5, h: 0.7 },
  // a subject box that wants about half the frame height
  subject: { x: 0.35, y: 0.25, w: 0.3, h: 0.5 },
  zoom: 1,
  score: 0.8,
  confidence: 0.8,
  source: 'on-device',
  idea: 'test',
  aspect: '3:4',
};

test('the coach says how far to move, not just which way', () => {
  // subject overfills the frame: it is too close, so the cue must name the gap
  const g = computeGuidance({
    target,
    tracked: { x: 0.3, y: 0.2, w: 0.4, h: 0.8 },
    roll: 0,
    zoom: 1,
    targetZoom: 1,
    targetAspect: '3:4',
  });
  assert.equal(g.kind, 'scale');
  assert.match(g.label, /^Step back/);
  assert.match(g.label, /≈\d/, `no distance in the cue: ${g.label}`);
  assert.ok(g.range && g.range.now < g.range.want, 'being too close means now < want');
});

test('a subject that is too small asks to move closer, with the gap attached', () => {
  const g = computeGuidance({
    target,
    tracked: { x: 0.42, y: 0.42, w: 0.14, h: 0.2 },
    roll: 0,
    zoom: 1,
    targetZoom: 1,
    targetAspect: '3:4',
  });
  assert.equal(g.kind, 'scale');
  assert.match(g.label, /^Move closer/);
  assert.match(g.label, /≈\d/);
});

test('far away, the gap is too big to guess at, so the cue stays plain', () => {
  // both boxes are tiny and both distances are estimates: at ~20 m versus ~30 m the
  // error bars swallow a metre of precision, so we say "move closer", not "10 m"
  const farTarget: TargetFrame = { ...target, subject: { x: 0.35, y: 0.25, w: 0.3, h: 0.06 } };
  const g = computeGuidance({
    target: farTarget,
    tracked: { x: 0.42, y: 0.455, w: 0.16, h: 0.09 },
    roll: 0,
    zoom: 1,
    targetZoom: 1,
    targetAspect: '3:4',
  });
  assert.equal(g.kind, 'scale');
  assert.ok(g.range, 'a range should still be reported for the readout');
  assert.ok(Math.abs(g.range!.want - g.range!.now) > 9);
  assert.equal(g.label, 'Move closer', `should not quote a metre figure here: ${g.label}`);
});

test('no subject box means no invented distance', () => {
  const g = computeGuidance({
    target,
    tracked: null,
    roll: 0,
    zoom: 1,
    targetZoom: 1,
    targetAspect: '3:4',
  });
  assert.equal(g.kind, 'searching');
  assert.equal(g.range ?? null, null);
});

test('the readout only appears once the subject is actually tracked', () => {
  const tracked = computeGuidance({
    target,
    tracked: { x: 0.35, y: 0.25, w: 0.3, h: 0.5 },
    roll: 0,
    zoom: 1,
    targetZoom: 1,
    targetAspect: '3:4',
  });
  assert.ok(tracked.range, 'a tracked subject should carry a distance');
  const metres = tracked.range!.now;
  assert.ok(metres > 0.3 && metres < 40);
});
