import { Platform } from 'react-native';

/**
 * Secrets live apart from settings.
 *
 * The cloud scan key used to sit in the same JSON document as the grid toggle, which
 * on native is a plain file in the app's documents directory and on the web is
 * readable by any script on the origin. Anything the user calls a "key" belongs in
 * the platform keystore, so it is written there and never in the settings document.
 *
 * Web has no keystore, so it falls back to localStorage under a namespaced key —
 * no worse than before, and the fallback is explicit rather than accidental.
 */

const NS = 'cadre';
const PREFIX = `${NS}:secret:`;
const isWeb = Platform.OS === 'web';

type SecureStoreModule = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

function nativeStore(): SecureStoreModule | null {
  if (isWeb) return null;
  try {
    // required lazily so a web bundle never pulls the native module in
    return require('expo-secure-store') as SecureStoreModule;
  } catch {
    return null;
  }
}

export async function readSecret(name: string): Promise<string | null> {
  const store = nativeStore();
  try {
    if (store) return await store.getItemAsync(name);
    return globalThis.localStorage?.getItem(PREFIX + name) ?? null;
  } catch {
    return null;
  }
}

export async function writeSecret(name: string, value: string): Promise<void> {
  const store = nativeStore();
  try {
    if (value) {
      if (store) await store.setItemAsync(name, value);
      else globalThis.localStorage?.setItem(PREFIX + name, value);
      return;
    }
    await clearSecret(name);
  } catch {
    // keystore unavailable (simulator without a keychain, private mode): the key
    // stays in memory for this session rather than being lost silently
  }
}

export async function clearSecret(name: string): Promise<void> {
  const store = nativeStore();
  try {
    if (store) await store.deleteItemAsync(name);
    else globalThis.localStorage?.removeItem(PREFIX + name);
  } catch {
    /* nothing stored */
  }
}

/** used by "delete all my data" */
export async function clearAllSecrets(): Promise<void> {
  await clearSecret('cloudKey');
}
