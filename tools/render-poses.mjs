/**
 * Renders twelve pose rigs to a PNG contact strip so the skeletons can be
 * eyeballed without a device. Not part of the app bundle.
 *
 *   node --import tsx tools/render-poses.mjs
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { POSES, POSE_BY_ID } from '../src/poses/library.ts';

const ids = [
  'stand-relaxed-l-full', 'hands-hips-wide-l-full', 'arms-crossed-low-l-full', 'contrapposto-hip-l-full',
  'lean-wall-shoulder-l-full', 'look-back-over-l-full', 'jump-star-l-full', 'sit-step-elbows-l-full',
  'lie-side-head-l-full', 'hug-knees-wrapped-l-full', 'crouch-hero-hand-l-full', 'back-view-hair-l-full',
];
const BONES = [
  ['head', 'neck'], ['neck', 'lShoulder'], ['neck', 'rShoulder'], ['lShoulder', 'rShoulder'],
  ['lShoulder', 'lElbow'], ['lElbow', 'lWrist'], ['rShoulder', 'rElbow'], ['rElbow', 'rWrist'],
  ['lShoulder', 'lHip'], ['rShoulder', 'rHip'], ['lHip', 'rHip'], ['lHip', 'lKnee'],
  ['lKnee', 'lAnkle'], ['rHip', 'rKnee'], ['rKnee', 'rAnkle'],
];
const cell = 132;
const cols = 6;
const png = new PNG({ width: cell * cols, height: cell * Math.ceil(ids.length / cols) });
const put = (x, y, c) => {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= png.width || py >= png.height) return;
  const i = (py * png.width + px) * 4;
  png.data[i] = c[0];
  png.data[i + 1] = c[1];
  png.data[i + 2] = c[2];
  png.data[i + 3] = 255;
};
const line = (x0, y0, x1, y1, w, c) => {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
  for (let s = 0; s <= steps; s++) {
    const t = s / Math.max(1, steps);
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    for (let dx = -w; dx <= w; dx++) {
      for (let dy = -w; dy <= w; dy++) if (dx * dx + dy * dy <= w * w) put(x + dx, y + dy, c);
    }
  }
};

ids.forEach((id, n) => {
  const pose = POSE_BY_ID[id] ?? POSES.find((p) => p.id === id);
  const ox = (n % cols) * cell;
  const oy = Math.floor(n / cols) * cell;
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) put(ox + x, oy + y, [17, 17, 18]);
  const j = pose.rig.joints;
  const at = (k) => [ox + j[k][0] * cell, oy + j[k][1] * cell * 1.333 * 0.75];
  const cream = [243, 237, 226];
  BONES.forEach(([a, b]) => {
    const A = at(a);
    const B = at(b);
    line(A[0], A[1], B[0], B[1], 2.2, cream);
  });
  const head = at('head');
  const r = pose.rig.headR * cell;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) put(head[0] + dx, head[1] + dy, cream);
  console.log(pose.id, '→', pose.name);
});

const out = process.argv[2] ?? 'docs/reference/pose-rig-check.png';
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out);
