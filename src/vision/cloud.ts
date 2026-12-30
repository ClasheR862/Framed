import type { AspectId, TargetFrame } from './types';
import { clamp01 } from './types';

/**
 * Optional cloud "Pro Scan".
 *
 * Hybrid by design: the on-device coach always works. When the user has configured an
 * endpoint (see server/cloud-scan.js) we send one downscaled JPEG and get back a
 * richer proposal. Anything that goes wrong — no network, no key, rate limit, the
 * provider being unavailable in a region — falls back to on-device without a dead end.
 */

export type CloudScanConfig = {
  endpoint: string;
  key?: string;
};

export type CloudScanResult = TargetFrame & { note?: string };

export type CloudScanErrorKind = 'no-endpoint' | 'network' | 'region' | 'quota' | 'bad-response';

export class CloudScanError extends Error {
  kind: CloudScanErrorKind;
  constructor(kind: CloudScanErrorKind, message: string) {
    super(message);
    this.kind = kind;
    this.name = 'CloudScanError';
  }
}

type CloudPayload = {
  frame?: { x: number; y: number; w: number; h: number };
  subject?: { x: number; y: number; w: number; h: number };
  zoom?: number;
  idea?: string;
  note?: string;
  confidence?: number;
};

const TIMEOUT_MS = 12000;

export async function cloudScan(
  imageBase64: string,
  opts: { aspect: AspectId; viewportAspect: number; config: CloudScanConfig },
): Promise<CloudScanResult> {
  const endpoint = opts.config.endpoint?.trim();
  if (!endpoint) throw new CloudScanError('no-endpoint', 'No scan server configured');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let json: CloudPayload;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(opts.config.key ? { Authorization: `Bearer ${opts.config.key}` } : {}),
      },
      body: JSON.stringify({
        image: imageBase64,
        aspect: opts.aspect,
        viewportAspect: opts.viewportAspect,
        want: 'composition',
      }),
      signal: controller.signal,
    });
    if (res.status === 429) throw new CloudScanError('quota', 'Scan limit reached');
    if (res.status === 451 || res.status === 403) {
      throw new CloudScanError('region', 'Scanning is not available in your region');
    }
    if (!res.ok) throw new CloudScanError('network', `Scan failed (${res.status})`);
    json = (await res.json()) as CloudPayload;
  } catch (err) {
    if (err instanceof CloudScanError) throw err;
    const message = err instanceof Error && err.name === 'AbortError' ? 'Scan timed out' : 'Could not reach the scan server';
    throw new CloudScanError('network', message);
  } finally {
    clearTimeout(timer);
  }

  if (!json?.frame) throw new CloudScanError('bad-response', 'Scanner returned no frame');

  const frame = json.frame;
  const subject = json.subject ?? {
    x: clamp01(frame.x + frame.w * 0.2),
    y: clamp01(frame.y + frame.h * 0.2),
    w: clamp01(frame.w * 0.6),
    h: clamp01(frame.h * 0.6),
  };

  return {
    frame: normalizeRect(frame),
    subject: normalizeRect(subject),
    zoom: json.zoom && json.zoom >= 1 ? json.zoom : 1,
    score: 0.8,
    confidence: clamp01(json.confidence ?? 0.75),
    source: 'cloud',
    idea: json.idea ?? 'Found the shot',
    note: json.note,
    aspect: opts.aspect,
  };
}

function normalizeRect(r: { x: number; y: number; w: number; h: number }) {
  const w = Math.min(1, Math.max(0.08, r.w));
  const h = Math.min(1, Math.max(0.08, r.h));
  return {
    x: Math.min(Math.max(0, r.x), 1 - w),
    y: Math.min(Math.max(0, r.y), 1 - h),
    w,
    h,
  };
}
