import { readPhotoBytes } from './storage';
import { base64ToBytes, decodeJpeg } from '../develop/io';
import { fitWithin } from '../develop/engine';
import type { ImagePixels } from '../develop/types';

/**
 * Loads a stored frame back into pixels. The photo file is the source of truth; the
 * recipe lives beside it, which is what makes every edit re-editable forever.
 *
 * Full-size pixels are ~17 MB at 2400x1800, so the cache is capped and evicts the
 * least recently used entry. Unbounded, opening a dozen frames walked a phone
 * straight into an out-of-memory crash.
 */
const MAX_FULL = 3;
const cache = new Map<string, ImagePixels>();
const previews = new Map<string, ImagePixels>();

function remember(id: string, px: ImagePixels): void {
  cache.delete(id);
  cache.set(id, px);
  while (cache.size > MAX_FULL) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** drop a photo from memory as soon as it is deleted from the library */
export function forgetEntryPixels(id: string): void {
  cache.delete(id);
  for (const key of [...previews.keys()]) if (key.startsWith(`${id}:`)) previews.delete(key);
}

export async function loadEntryPixels(id: string, uri: string): Promise<ImagePixels | null> {
  const cached = cache.get(id);
  if (cached) {
    // refresh recency
    remember(id, cached);
    return cached;
  }
  try {
    let bytes: Uint8Array | null = null;
    if (uri.startsWith('data:')) {
      bytes = base64ToBytes(uri);
    } else {
      bytes = await readPhotoBytes(id);
    }
    if (!bytes || bytes.length < 100) return null;
    const px = decodeJpeg(bytes);
    remember(id, px);
    return px;
  } catch {
    return null;
  }
}

export async function loadPreviewPixels(id: string, uri: string, maxEdge = 780): Promise<ImagePixels | null> {
  const key = `${id}:${maxEdge}`;
  const cached = previews.get(key);
  if (cached) return cached;
  const px = await loadEntryPixels(id, uri);
  if (!px) return null;
  const small = fitWithin(px, maxEdge);
  previews.set(key, small);
  while (previews.size > 6) {
    const oldest = previews.keys().next().value;
    if (oldest === undefined) break;
    previews.delete(oldest);
  }
  return small;
}
