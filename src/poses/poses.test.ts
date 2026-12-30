import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARCHETYPE_COUNT,
  ARCHETYPES,
  POSES,
  POSE_BY_ID,
  POSE_COUNT,
  getPose,
  moodCounts,
  searchPoses,
} from './library';
import { BASE_JOINTS, OPPOSITE_JOINT, frameRig, makeRig, mirrorRig, rigBounds } from './rigs';
import { ALL_JOINTS, ANGLE_CUE, FRAMING_ZOOM, MOODS, type Joint } from './types';

test('the library is big enough to be a library', () => {
  assert.ok(ARCHETYPE_COUNT >= 24, `only ${ARCHETYPE_COUNT} archetypes`);
  assert.ok(POSE_COUNT >= 200, `only ${POSE_COUNT} poses`);
  assert.equal(new Set(POSES.map((p) => p.id)).size, POSE_COUNT, 'ids must be unique');
  assert.equal(new Set(POSES.map((p) => p.name)).size, POSE_COUNT, 'names must be unique');
  assert.equal(Object.keys(POSE_BY_ID).length, POSE_COUNT);
});

test('every pose is findable by id and carries a usable overlay', () => {
  POSES.forEach((p) => {
    assert.equal(POSE_BY_ID[p.id], p);
    assert.equal(getPose(p.id), p);
    assert.ok(p.cues.length >= 3, `${p.id} has ${p.cues.length} cues`);
    p.cues.forEach((c) => {
      assert.ok(c.length > 8 && c.length <= 58, `${p.id}: cue too long or too short: "${c}"`);
    });
    assert.equal(p.cues[p.cues.length - 1], ANGLE_CUE[p.angle]);
    assert.ok(p.name.length <= 50, `${p.id}: name too long (${p.name.length})`);
    assert.ok(p.short.length > 0);
    assert.ok(p.settings.length >= 1);
  });
  assert.equal(getPose(null), null);
  assert.equal(getPose('no-such-pose'), null);
});

test('the skeleton is a human body, not noise', () => {
  POSES.forEach((p) => {
    ALL_JOINTS.forEach((k) => {
      const [x, y] = p.rig.joints[k];
      assert.ok(Number.isFinite(x) && Number.isFinite(y), `${p.id}:${k} is not a number`);
      // close crops push the legs out of frame on purpose; the head never leaves it
      assert.ok(x > -0.6 && x < 1.6 && y > -0.6 && y < 1.9, `${p.id}:${k} is wildly off-frame`);
    });
    const j = p.rig.joints;
    assert.ok(p.rig.headR > 0.02 && p.rig.headR < 0.09, `${p.id}: head radius ${p.rig.headR}`);
    const upright = !['lie-back', 'lie-side', 'sit-ground', 'hug-knees', 'crouch-hero'].includes(p.archetypeId);
    if (upright) {
      assert.ok(j.head[1] > 0 && j.head[1] < 0.42, `${p.id}: head at y=${j.head[1]}`);
      const shoulders = (j.lShoulder[1] + j.rShoulder[1]) / 2;
      const hips = (j.lHip[1] + j.rHip[1]) / 2;
      assert.ok(shoulders < hips, `${p.id}: shoulders below hips`);
    }
  });
});

test('rig helpers never mutate the shared base figure', () => {
  const before = JSON.stringify(BASE_JOINTS);
  const custom = makeRig({ lWrist: [0.2, 0.3] });
  // the patch lands where asked (the x is then spread outward from centre)
  assert.equal(custom.joints.lWrist[1], 0.3);
  assert.ok(custom.joints.lWrist[0] < 0.2, 'the wrist should be pushed away from the centre line');
  assert.deepEqual(custom.joints.rWrist, makeRig().joints.rWrist);
  const mirrored = mirrorRig(custom);
  assert.deepEqual(mirrored.joints.rWrist, [1 - custom.joints.lWrist[0], custom.joints.lWrist[1]]);
  frameRig(custom, 'close');
  assert.equal(JSON.stringify(BASE_JOINTS), before, 'base joints were mutated');

  // the crop actually changes the shape
  const full = rigBounds(frameRig(custom, 'full'));
  const close = rigBounds(frameRig(custom, 'close'));
  assert.ok(FRAMING_ZOOM.close > FRAMING_ZOOM.full);
  assert.ok(close.h > full.h, 'a close crop should magnify the body');
});

test('sides are real mirrors of each other', () => {
  const pairs = POSES.filter((p) => p.side === 'right');
  assert.ok(pairs.length > 40, 'expected plenty of mirrored poses');
  pairs.forEach((right) => {
    const left = POSE_BY_ID[right.id.replace(/-r-/, '-l-')];
    assert.ok(left, `${right.id} has no left twin`);
    assert.equal(left!.name.replace(' · Right', ''), right.name.replace(' · Right', ''));
    (Object.keys(right.rig.joints) as Joint[]).forEach((k) => {
      // mirroring flips x and swaps left for right, so compare across the body
      const a = right.rig.joints[k];
      const b = left!.rig.joints[OPPOSITE_JOINT[k]];
      assert.ok(Math.abs(a[0] + b[0] - 1) < 1e-9, `${right.id}:${k} is not mirrored`);
      assert.ok(Math.abs(a[1] - b[1]) < 1e-9, `${right.id}:${k} moved vertically`);
    });
  });
});

test('search ranks names above tags and honours filters', () => {
  const hands = searchPoses('hands');
  assert.ok(hands.length > 10);
  assert.ok(hands[0].name.toLowerCase().startsWith('hands'), `got ${hands[0].name}`);

  const jump = searchPoses('jump');
  assert.equal(jump[0].archetypeId, 'jump');

  const cafe = searchPoses('cafe');
  assert.ok(cafe.length > 0);
  assert.ok(cafe.every((p) => p.settings.includes('cafe') || p.name.toLowerCase().includes('cafe')));

  const night = searchPoses('night');
  assert.ok(night.every((p) => p.settings.includes('night')));

  assert.equal(searchPoses('').length, POSE_COUNT);

  const gentle = searchPoses('', { mood: 'gentle' });
  assert.ok(gentle.length > 0 && gentle.every((p) => p.mood === 'gentle'));

  const saved = [POSES[0].id, POSES[7].id];
  const savedOnly = searchPoses('', { saved, savedOnly: true });
  assert.equal(savedOnly.length, 2);

  assert.deepEqual(searchPoses('zzzzz'), []);
  assert.ok(searchPoses('moonshot').length === 0);
});

test('mood counts add up and every mood has content', () => {
  const counts = moodCounts();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.equal(total, POSE_COUNT);
  MOODS.forEach((m) => assert.ok((counts[m.id] ?? 0) > 0, `${m.id} is empty`));
});

test('every archetype contributes at least one pose per crop it declares', () => {
  ARCHETYPES.forEach((a) => {
    const mine = POSES.filter((p) => p.archetypeId === a.id);
    const sides = a.mirror ? 2 : 1;
    assert.equal(mine.length, a.variants.length * sides * a.framings.length, `${a.id} produced ${mine.length}`);
    a.framings.forEach((f) => {
      assert.ok(mine.some((p) => p.framing === f), `${a.id} has no ${f} crop`);
    });
  });
});
