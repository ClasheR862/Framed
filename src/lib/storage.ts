import { Platform } from 'react-native';
import { bytesToBase64 } from '../develop/io';

/**
 * Tiny persistence layer.
 *
 * Native: files in the app's document directory (no account, no cloud, nothing leaves
 * the device). Web: localStorage, purely so the browser preview behaves like the app.
 */
const isWeb = Platform.OS === 'web';
const NS = 'cadre';

/**
 * Browsers cap localStorage at ~5 MB and hold it on the main thread, so photo
 * bytes never belong there. When IndexedDB exists the JPEGs live there and the
 * JSON keeps only metadata plus a thumbnail; without it (older browsers, jsdom
 * in the smoke test) we fall back to the data URI in localStorage exactly as
 * before, so nothing breaks.
 */
export const webBlobStore: boolean = isWeb && typeof (globalThis as { indexedDB?: IDBFactory }).indexedDB !== 'undefined';
const BLOB_DB = `${NS}-blobs`;
const BLOB_STORE = 'photos';

function openBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(BLOB_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) db.createObjectStore(BLOB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T | null> {
  if (!webBlobStore) return null;
  try {
    const db = await openBlobDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, mode);
      const req = fn(tx.objectStore(BLOB_STORE));
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function putPhotoBytes(id: string, bytes: Uint8Array): Promise<void> {
  await withStore('readwrite', (store) => store.put(bytes, id));
}

export async function getPhotoBytes(id: string): Promise<Uint8Array | null> {
  const found = await withStore<Uint8Array>('readonly', (store) => store.get(id));
  if (!found) return null;
  return found instanceof Uint8Array ? found : new Uint8Array(found as ArrayBuffer);
}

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
    // the durable copy goes to IndexedDB; the data URI is only for right now
    await putPhotoBytes(id, bytes);
    return `data:image/jpeg;base64,${bytesToBase64(bytes)}`;
  }
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const file = new File(Paths.document, `${NS}-${id}.jpg`);
  await file.write(bytes);
  return file.uri;
}

export async function readPhotoBytes(id: string): Promise<Uint8Array | null> {
  try {
    if (isWeb) return await getPhotoBytes(id);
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
    if (isWeb) {
      await withStore('readwrite', (store) => store.delete(id));
      return;
    }
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const file = new File(Paths.document, `${NS}-${id}.jpg`);
    if (file.exists) file.delete();
  } catch {
    /* ignore */
  }
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
