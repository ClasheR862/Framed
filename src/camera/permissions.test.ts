import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyCamera, type CameraEnv } from './permissions';

const webEnv: CameraEnv = { isWeb: true, secure: true, embedded: false, hasMediaDevices: true };
const nativeEnv: CameraEnv = { isWeb: false, secure: true, embedded: false, hasMediaDevices: false };

test('a granted camera is the only "ok"', () => {
  assert.equal(classifyCamera({ ...webEnv, granted: true }).block, 'ok');
  assert.equal(classifyCamera({ ...nativeEnv, granted: true }).block, 'ok');
});

test('an insecure page says so, and does not ask you to retry', () => {
  const v = classifyCamera({ ...webEnv, secure: false, granted: false });
  assert.equal(v.block, 'insecure-origin');
  assert.match(v.detail, /https/i);
  assert.equal(v.retryable, false);
});

test('a page inside a frame blames the frame, not the user', () => {
  const v = classifyCamera({ ...webEnv, embedded: true, granted: false });
  assert.equal(v.block, 'embedded');
  assert.match(v.detail, /own tab/i);
  // still retryable: open it in a tab and it works
  assert.equal(v.retryable, true);
});

test('a browser with no camera is told plainly, without a pointless retry loop', () => {
  const v = classifyCamera({ ...webEnv, hasMediaDevices: false });
  assert.equal(v.block, 'no-device');
  assert.equal(v.retryable, false);
});

test('denied and dismissed are different problems with different fixes', () => {
  const denied = classifyCamera({ ...webEnv, granted: false, canAskAgain: false });
  const dismissed = classifyCamera({ ...webEnv, granted: false, canAskAgain: true });
  assert.equal(denied.block, 'denied');
  assert.match(denied.detail, /settings/i);
  assert.equal(dismissed.block, 'dismissed');
  assert.match(dismissed.detail, /again/i);
  assert.notEqual(denied.headline, dismissed.headline);
});

test('a thrown permission call is an error, not a silent demo', () => {
  const v = classifyCamera({ ...webEnv, threw: true });
  assert.equal(v.block, 'error');
  assert.equal(v.retryable, true);
});

test('an unanswered prompt stays pending instead of pretending to be blocked', () => {
  const v = classifyCamera({ ...webEnv, granted: null });
  assert.equal(v.block, 'pending');
  // nothing is claimed to the user while we are still waiting
  assert.equal(v.headline, 'Starting the camera');
});

test('every blocked verdict has something to say', () => {
  const verdicts = [
    classifyCamera({ ...webEnv, secure: false }),
    classifyCamera({ ...webEnv, embedded: true }),
    classifyCamera({ ...webEnv, hasMediaDevices: false }),
    classifyCamera({ ...webEnv, granted: false, canAskAgain: false }),
    classifyCamera({ ...webEnv, granted: false, canAskAgain: true }),
    classifyCamera({ ...webEnv, threw: true }),
  ];
  for (const v of verdicts) {
    assert.notEqual(v.block, 'ok');
    assert.ok(v.headline.length > 4, `no headline for ${v.block}`);
    assert.ok(v.detail.length > 20, `no actionable detail for ${v.block}`);
  }
});
