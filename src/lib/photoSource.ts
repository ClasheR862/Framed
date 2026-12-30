import { readPhotoBytes } from './storage';
import { base64ToBytes, decodeJpeg } from '../develop/io';
import { fitWithin } from '../develop/engine';
import type { ImagePixels } from '../develop/types';

/**
 * Loads a stored frame back into pixels. The photo file is the source of truth; the
 * recipe lives beside it, which is what makes every edit re-editable forever.
 */
const cache = new Map<string, ImagePixels>();

export async function loadEntryPixels(id: string, uri: string): Promise<ImagePixels | null> {
  const cached = cache.get(id);
  if (cached) return cached;
  try {
    let bytes: Uint8Array | null = null;
    if (uri.startsWith('data:')) {
      bytes = base64ToBytes(uri);
    } else {
      bytes = await readPhotoBytes(id);
    }
    if (!bytes || bytes.length < 100) return null;
    const px = decodeJpeg(bytes);
    cache.set(id, px);
    return px;
  } catch {
    return null;
  }
}

export async function loadPreviewPixels(id: string, uri: string, maxEdge = 780): Promise<ImagePixels | null> {
  const px = await loadEntryPixels(id, uri);
  if (!px) return null;
  return fitWithin(px, maxEdge);
}
