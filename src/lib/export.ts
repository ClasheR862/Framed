import { Platform } from 'react-native';
import { brand } from '../brand';

export type SaveOutcome = { ok: boolean; message: string; uri?: string };

/** Saves finished JPEG bytes to the gallery (native) or triggers a download (web). */
export async function saveToGallery(bytes: Uint8Array, name = `${brand.name.toLowerCase()}-frame.jpg`): Promise<SaveOutcome> {
  if (Platform.OS === 'web') {
    try {
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const b64 = globalThis.btoa(binary);
      const a = globalThis.document.createElement('a');
      a.href = `data:image/jpeg;base64,${b64}`;
      a.download = name;
      a.click();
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
