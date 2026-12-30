import { Platform } from 'react-native';
import { brand } from '../brand';

export type SaveOutcome = { ok: boolean; message: string; uri?: string };

/** Saves finished JPEG bytes to the gallery (native) or triggers a download (web). */
export async function saveToGallery(bytes: Uint8Array, name = `${brand.name.toLowerCase()}-frame.jpg`): Promise<SaveOutcome> {
  if (Platform.OS === 'web') {
    try {
      // Hand the browser bytes and let it own the file. The old path base64-encoded
      // the whole JPEG into a data: URL, which meant a multi-megabyte string built
      // one character at a time and a URL longer than some browsers accept.
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      const blob = new Blob([buffer], { type: 'image/jpeg' });
      const url = URL.createObjectURL(blob);
      const a = globalThis.document.createElement('a');
      a.href = url;
      a.download = name;
      globalThis.document.body.appendChild(a);
      a.click();
      a.remove();
      // give the download a moment to start before the URL is revoked
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return { ok: true, message: 'Saved to your downloads' };
    } catch {
      return { ok: false, message: 'Could not save the file' };
    }
  }

  try {
    const MediaLibrary = require('expo-media-library') as typeof import('expo-media-library');
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (!perm.granted) return { ok: false, message: 'Photo permission is needed to save' };
    const file = new File(Paths.cache, name);
    if (file.exists) file.delete();
    await file.write(bytes);
    await MediaLibrary.saveToLibraryAsync(file.uri);
    return { ok: true, message: 'Saved to your gallery', uri: file.uri };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Could not save' };
  }
}
