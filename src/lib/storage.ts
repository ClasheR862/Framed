import { Platform } from 'react-native';

/**
 * Tiny persistence layer.
 *
 * Native: files in the app's document directory (no account, no cloud, nothing leaves
 * the device). Web: localStorage, purely so the browser preview behaves like the app.
 */
const isWeb = Platform.OS === 'web';
const NS = 'cadre';

function webKey(key: string) {
  return `${NS}:${key}`;
}

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    if (isWeb) {
      const raw = globalThis.localStorage?.getItem(webKey(key));
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = new File(Paths.document, `${NS}-${key}.json`);
    if (!file.exists) return null;
    const text = await file.text();
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    const text = JSON.stringify(value);
    if (isWeb) {
      globalThis.localStorage?.setItem(webKey(key), text);
      return;
    }
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = new File(Paths.document, `${NS}-${key}.json`);
    await file.write(text);
  } catch {
    /* persistence is best-effort; the app keeps working in memory */
  }
}

export async function savePhotoBytes(id: string, bytes: Uint8Array): Promise<string> {
  if (isWeb) {
    // browser preview: keep a data URI so <Image> can render it
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const b64 = globalThis.btoa ? globalThis.btoa(binary) : '';
    return `data:image/jpeg;base64,${b64}`;
  }
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const file = new File(Paths.document, `${NS}-${id}.jpg`);
  await file.write(bytes);
  return file.uri;
}

export async function readPhotoBytes(id: string): Promise<Uint8Array | null> {
  try {
    if (isWeb) return null;
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = new File(Paths.document, `${NS}-${id}.jpg`);
    if (!file.exists) return null;
    return await file.bytes();
  } catch {
    return null;
  }
}

export async function deletePhotoBytes(id: string): Promise<void> {
  try {
    if (isWeb) return;
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = new File(Paths.document, `${NS}-${id}.jpg`);
    if (file.exists) file.delete();
  } catch {
    /* ignore */
  }
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
