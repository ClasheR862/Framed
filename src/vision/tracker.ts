import type { Rect } from './types';
import { clamp } from './types';

/**
 * Keeps the marked frame glued to the subject between (cheap, infrequent) analyses by
 * dead-reckoning from the device's rotation rate. Analysis snapshots land a few times a
 * second; the gyro runs at 60Hz, so this is what makes the frame feel live instead of
 * stuttering from sample to sample.
 *
 * Sign convention: yawing the phone to the right moves content to the left.
 */
const APPROX_HFOV_DEG = 70;
const APPROX_VFOV_DEG = 50;

export type TrackState = {
  box: Rect | null;
  confidence: number;
  /** true when we have not had a real observation for a while */
  stale: boolean;
};

export class SubjectTracker {
  private box: Rect | null = null;
  private confidence = 0;
  private lastObservationAt = 0;
  private smoothing = 0.55;

  reset() {
    this.box = null;
    this.confidence = 0;
    this.lastObservationAt = 0;
  }

  observe(box: Rect, confidence: number, now: number) {
    if (!this.box || this.confidence < 0.2) {
      this.box = { ...box };
    } else {
      const s = this.smoothing;
      this.box = {
        x: this.box.x + (box.x - this.box.x) * s,
        y: this.box.y + (box.y - this.box.y) * s,
        w: this.box.w + (box.w - this.box.w) * s,
        h: this.box.h + (box.h - this.box.h) * s,
      };
    }
    this.confidence = this.confidence * 0.4 + confidence * 0.6;
    this.lastObservationAt = now;
  }

  /** dxDeg: rotation rate integrated over the interval (right positive) */
  applyMotion(dxDeg: number, dyDeg: number) {
    if (!this.box) return;
    const shiftX = -(dxDeg / APPROX_HFOV_DEG);
    const shiftY = dyDeg / APPROX_VFOV_DEG;
    this.box = {
      ...this.box,
      x: clamp(this.box.x + shiftX, -0.35, 1.35),
      y: clamp(this.box.y + shiftY, -0.35, 1.35),
    };
  }

  get(now: number): TrackState {
    return {
      box: this.box,
      confidence: this.confidence,
      stale: this.box ? now - this.lastObservationAt > 1200 : true,
    };
  }
}
