import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGuidance, TOLERANCE, trackFrame } from './guidance';
import { proposeFrame } from './framing';
import { analyzeFrame } from './analysis';
import { SubjectTracker } from './tracker';
import type { TargetFrame } from './types';
import type { GuidanceInput } from './guidance';

const target: TargetFrame = {
  frame: { x: 0.2, y: 0.15, w: 0.5, h: 0.6 },
  subject: { x: 0.3, y: 0.3, w: 0.3, h: 0.3 },
  zoom: 1,
  score: 0.8,
  confidence: 0.8,
  source: 'on-device',
  idea: 'test',
};

const base = {
  target,
  roll: 0,
  zoom: 1,
  targetZoom: 1,
  targetAspect: '3:4' as const,
};

test('aligned subject is ready', () => {
  const g = computeGuidance({
    ...base,
    tracked: { x: 0.3, y: 0.3, w: 0.3, h: 0.3 },
  });
  assert.equal(g.kind, 'ready');
  assert.equal(g.progress, 1);
});

test('when the content sits below the frame we aim down', () => {
  const g = computeGuidance({
    ...base,
    // subject centre is at 0.8, frame centre is at 0.5 -> content below the window
    tracked: { x: 0.35, y: 0.7, w: 0.3, h: 0.3 },
  });
  assert.equal(g.kind, 'move');
  assert.equal(g.arrow, 'down');
  assert.match(g.label, /down/);
});

test('when the content sits right of the frame we aim right', () => {
  const g = computeGuidance({
    ...base,
    tracked: { x: 0.62, y: 0.3, w: 0.3, h: 0.3 },
  });
  assert.equal(g.kind, 'move');
  assert.equal(g.arrow, 'right');
});

test('nearly aligned with a suggested zoom nudges you to zoom', () => {
  const g = computeGuidance({
    ...base,
    target: { ...target, zoom: 2 },
    targetZoom: 2,
    zoom: 1,
    tracked: { x: 0.42, y: 0.3, w: 0.3, h: 0.3 },
  });
  assert.equal(g.kind, 'zoom');
  assert.match(g.label, /2x/);
});

test('aligned beats the zoom nudge — you can always shoot at 1x', () => {
  const g = computeGuidance({
    ...base,
    target: { ...target, zoom: 2 },
    targetZoom: 2,
    zoom: 1,
    tracked: { x: 0.3, y: 0.3, w: 0.3, h: 0.3 },
  });
  assert.equal(g.kind, 'ready');
});

test('a subject that fills too much of the frame asks for a step back', () => {
  const g = computeGuidance({
    ...base,
    tracked: { x: 0.22, y: 0.22, w: 0.55, h: 0.55 },
  });
  assert.equal(g.kind, 'scale');
  assert.match(g.label, /Step back/);
});

test('a tilted horizon blocks ready until levelled', () => {
  const g = computeGuidance({
    ...base,
    roll: 8,
    tracked: { x: 0.3, y: 0.3, w: 0.3, h: 0.3 },
  });
  assert.equal(g.kind, 'level');
});

test('tolerance boundaries are inclusive', () => {
  const g = computeGuidance({
    ...base,
    roll: TOLERANCE.roll,
    tracked: { x: 0.3 + TOLERANCE.position, y: 0.3, w: 0.3, h: 0.3 },
  });
  assert.equal(g.kind, 'ready');
});

test('no target means we ask for a scan, not a move', () => {
  const g = computeGuidance({ ...base, target: null, tracked: null });
  assert.equal(g.kind, 'searching');
});

test('trackFrame follows the subject', () => {
  const moved = trackFrame(target, { x: 0.4, y: 0.4, w: 0.3, h: 0.3 });
  assert.ok(moved.x > target.frame.x);
  assert.ok(moved.y > target.frame.y);
  assert.ok(Math.abs(moved.w - target.frame.w) < 1e-6);
});

test('proposal stays inside the viewfinder and keeps the aspect', () => {
  const analysis = analyzeFrame(syntheticScene());
  const p = proposeFrame(analysis, { aspect: '4:5', viewportAspect: 3 / 4 });
  assert.ok(p.frame.x >= 0 && p.frame.y >= 0);
  assert.ok(p.frame.x + p.frame.w <= 1.0001);
  assert.ok(p.frame.y + p.frame.h <= 1.0001);
  const normAspect = (p.frame.w / p.frame.h) * (3 / 4);
  assert.ok(Math.abs(normAspect - 4 / 5) < 0.02, `aspect drifted: ${normAspect}`);
  assert.ok(p.zoom >= 1);
});

test('analysis finds a detailed subject rather than a flat sky', () => {
  const img = syntheticScene();
  const a = analyzeFrame(img);
  // the textured block is drawn bottom-right of centre; the sky is flat top-left
  assert.ok(a.subject.y > 0.25, `subject should not be the sky: ${JSON.stringify(a.subject)}`);
  assert.ok(a.brightness > 0.1 && a.brightness < 0.95);
});

test('tracker dead-reckons from rotation and clamps', () => {
  const t = new SubjectTracker();
  t.observe({ x: 0.3, y: 0.3, w: 0.3, h: 0.3 }, 0.8, 0);
  t.applyMotion(7, 0); // yaw right -> content moves left
  const s = t.get(0);
  assert.ok(s.box && s.box.x < 0.3);
  t.applyMotion(0, 5); // pitch up -> content moves down
  const s2 = t.get(0);
  assert.ok(s2.box && s2.box.y > s.box!.y);
});

/** flat bright sky on top, a detailed colourful subject in the middle */
function syntheticScene() {
  const width = 120;
  const height = 160;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inSubject = y > height * 0.42 && y < height * 0.8 && x > width * 0.2 && x < width * 0.85;
      if (inSubject) {
        const checker = ((x >> 2) + (y >> 2)) % 2 === 0;
        data[i] = checker ? 210 : 40;
        data[i + 1] = checker ? 90 : 160;
        data[i + 2] = checker ? 60 : 220;
      } else {
        data[i] = 225;
        data[i + 1] = 235;
        data[i + 2] = 245;
      }
      data[i + 3] = 255;
    }
  }
  return { data, width, height };
}

/* --------------------------------------------------- ratio changes after a scan */

test('a frame composed for another ratio is refused, not nudged into', () => {
  const analysis = analyzeFrame(syntheticScene());
  const proposal = proposeFrame(analysis, { aspect: '4:5', viewportAspect: 3 / 4 });
  // the proposal remembers what it was composed for
  assert.equal(proposal.aspect, '4:5');

  const withRatio: GuidanceInput = { ...base, target: proposal, tracked: analysis.subject, targetAspect: '4:5' };
  const sameRatio = computeGuidance(withRatio);
  assert.notEqual(sameRatio.label, 'Frame was 4:5 — scan again');

  const changed = computeGuidance({ ...withRatio, targetAspect: '9:16' });
  assert.equal(changed.kind, 'searching');
  assert.match(changed.label, /scan again/i);
  assert.equal(changed.progress, 0);
});

test('a target saved before ratios were recorded still guides normally', () => {
  const analysis = analyzeFrame(syntheticScene());
  const legacy = proposeFrame(analysis, { aspect: '3:4', viewportAspect: 3 / 4 });
  delete legacy.aspect;
  const g = computeGuidance({ ...base, target: legacy, tracked: analysis.subject, targetAspect: '1:1' });
  // nothing to compare against, so it guides rather than blocking
  assert.notEqual(g.kind, 'searching');
});

/* -------------------------------------------------------- analysis at the border */

test('a subject at the edge of the frame is still found', () => {
  // a bright textured object low and left, dark quiet background everywhere else
  const w = 200;
  const h = 150;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inBlob = x < 55 && y > 85;
      const noise = ((x * 37 + y * 91) % 17) / 17;
      const v = inBlob ? 195 + noise * 60 : 30 + noise * 12;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = inBlob ? v * 0.9 : v + 6;
      data[i + 3] = 255;
    }
  }
  const a = analyzeFrame({ data, width: w, height: h });

  // the border ring used to be skipped by the sobel pass, so it was permanently flat
  let borderEdge = 0;
  for (let x = 0; x < a.cols; x++) borderEdge = Math.max(borderEdge, a.cells[(a.rows - 1) * a.cols + x].edge);
  assert.ok(borderEdge > 0.1, `the bottom row never received edge energy (${borderEdge})`);

  // and the subject is the thing standing in the corner, not the middle
  assert.ok(a.subject.y > 0.45, `subject box ignored the corner: y=${a.subject.y}`);
  assert.ok(a.subject.x < 0.35, `subject box drifted off the corner: x=${a.subject.x}`);
});
