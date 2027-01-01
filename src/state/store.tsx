import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AspectId } from '../vision/types';
import type { Recipe } from '../develop/types';
import { sanitizeRecipe, starterRecipe } from '../develop/looks';
import { deletePhotoBytes, eraseAll, newId, readJson, webBlobStore, writeJson } from '../lib/storage';
import { clearAllSecrets, readSecret, writeSecret } from '../lib/secrets';
import { consumeScan, refundScan as refundQuota, rollQuota, type QuotaState } from '../lib/quota';
import { forgetEntryPixels } from '../lib/photoSource';
import { brand } from '../brand';
import { BUILD } from '../config';

export type PhotoEntry = {
  id: string;
  createdAt: number;
  uri: string;
  width: number;
  height: number;
  aspect: AspectId;
  zoom: number;
  recipe: Recipe;
  favorite: boolean;
  /** printed on the Specs frame */
  specLine: string;
  /**
   * Small developed JPEG of this frame, used by the contact sheet. Keeping it
   * beside the photo means the library shows the look you made, not the raw
   * capture, without decoding a full-size file per cell.
   */
  thumbUri?: string;
};

/**
 * Anything read back from disk is treated as untrusted: it may have been
 * written by an older build, or the bytes may be gone. A photo without a valid
 * recipe used to leave Develop spinning forever.
 */
function sanitizePhotos(input: unknown): PhotoEntry[] {
  if (!Array.isArray(input)) return [];
  const out: PhotoEntry[] = [];
  input.forEach((raw) => {
    if (!raw || typeof raw !== 'object') return;
    const p = raw as Partial<PhotoEntry>;
    if (typeof p.id !== 'string' || !p.id) return;
    if (typeof p.uri !== 'string') return;
    out.push({
      id: p.id,
      createdAt: typeof p.createdAt === 'number' && Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
      uri: p.uri,
      thumbUri: typeof p.thumbUri === 'string' ? p.thumbUri : undefined,
      width: typeof p.width === 'number' ? p.width : 0,
      height: typeof p.height === 'number' ? p.height : 0,
      aspect: (['3:4', '4:5', '1:1', '9:16'].includes(p.aspect as string) ? p.aspect : '3:4') as AspectId,
      zoom: typeof p.zoom === 'number' && p.zoom > 0 ? p.zoom : 1,
      recipe: sanitizeRecipe(p.recipe),
      favorite: !!p.favorite,
      specLine: typeof p.specLine === 'string' ? p.specLine : '',
    });
  });
  return out;
}

export type Settings = {
  scanEngine: 'on-device' | 'cloud';
  cloudEndpoint: string;
  cloudKey: string;
  haptics: boolean;
  showGrid: boolean;
  showLevel: boolean;
  onboarded: boolean;
};

const defaultSettings: Settings = {
  scanEngine: 'on-device',
  cloudEndpoint: '',
  cloudKey: '',
  haptics: true,
  showGrid: true,
  showLevel: true,
  onboarded: false,
};

type AppContextValue = {
  hydrated: boolean;
  photos: PhotoEntry[];
  settings: Settings;
  /** ids of saved poses, and the pose currently guiding the viewfinder */
  favoritePoses: string[];
  activePoseId: string | null;
  pro: boolean;
  quota: QuotaState;
  scansLeft: number;
  addPhoto: (
    p: Omit<PhotoEntry, 'id' | 'createdAt' | 'favorite' | 'recipe' | 'specLine'> &
      Partial<Pick<PhotoEntry, 'id' | 'recipe' | 'specLine'>>,
  ) => PhotoEntry;
  updatePhoto: (id: string, patch: Partial<PhotoEntry>) => void;
  deletePhoto: (id: string) => void;
  toggleFavorite: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  /** hands back a scan that produced nothing */
  refundScan: () => void;
  /** deletes every photo, setting and cached file this device holds */
  eraseEverything: () => Promise<void>;
  togglePoseFavorite: (id: string) => void;
  setActivePose: (id: string | null) => void;
  takeScan: () => boolean;
  setPro: (v: boolean) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [favoritePoses, setFavoritePoses] = useState<string[]>([]);
  const [activePoseId, setActivePoseId] = useState<string | null>(null);
  const [pro, setProState] = useState(false);
  const [quota, setQuota] = useState<QuotaState>({ day: '', used: 0 });

  useEffect(() => {
    (async () => {
      const [savedPhotos, savedSettings, savedPro, savedQuota, savedPoses, savedActivePose] = await Promise.all([
        readJson<PhotoEntry[]>('photos'),
        readJson<Settings>('settings'),
        readJson<boolean>('pro'),
        readJson<QuotaState>('quota'),
        readJson<string[]>('favoritePoses'),
        readJson<string | null>('activePose'),
      ]);
      if (savedPhotos) setPhotos(sanitizePhotos(savedPhotos));
      if (savedSettings) setSettings({ ...defaultSettings, ...savedSettings });
      // the cloud key is not in that document: it lives in the platform keystore
      const savedKey = await readSecret('cloudKey');
      if (savedKey) setSettings((prev) => ({ ...prev, cloudKey: savedKey }));
      if (typeof savedPro === 'boolean') setProState(savedPro);
      if (savedQuota) setQuota(savedQuota);
      if (savedPoses) setFavoritePoses(savedPoses);
      if (savedActivePose !== null) setActivePoseId(savedActivePose);
      setHydrated(true);
    })();
  }, []);

  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      // keep the durable JPEG out of the JSON: on the web it lives in IndexedDB,
      // so this document stays a few KB instead of megabytes per photo
      const forDisk = webBlobStore
        ? photos.map((p) => (p.uri.startsWith('data:') ? { ...p, uri: '' } : p))
        : photos;
      void writeJson('photos', forDisk);
      const { cloudKey, ...settingsForDisk } = settings;
      void writeJson('settings', settingsForDisk);
      void writeSecret('cloudKey', cloudKey);
      void writeJson('pro', pro);
      void writeJson('quota', quota);
      void writeJson('favoritePoses', favoritePoses);
      void writeJson('activePose', activePoseId);
    }, 250);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [photos, settings, pro, quota, favoritePoses, activePoseId, hydrated]);

  const addPhoto = useCallback<AppContextValue['addPhoto']>((input) => {
    const entry: PhotoEntry = {
      id: input.id ?? newId(),
      createdAt: Date.now(),
      favorite: false,
      recipe: starterRecipe(),
      specLine: '',
      ...input,
    };
    setPhotos((prev) => [entry, ...prev]);
    return entry;
  }, []);

  const updatePhoto = useCallback((id: string, patch: Partial<PhotoEntry>) => {
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const deletePhoto = useCallback((id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, favorite: !p.favorite } : p)));
  }, []);

  const eraseEverything = useCallback(async () => {
    // bytes first, so a failure to wipe the store cannot leave files with no owner
    await Promise.all(photos.map((p) => deletePhotoBytes(p.id).catch(() => undefined)));
    await eraseAll();
    await clearAllSecrets();
    photos.forEach((p) => forgetEntryPixels(p.id));
    // keep the entitlement: it is a purchase, not something the user authored
    setPhotos([]);
    setFavoritePoses([]);
    setActivePoseId(null);
    setQuota({ day: '', used: 0 });
    setSettings({ ...defaultSettings, onboarded: true });
  }, [photos]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  /** Pro for the purposes of every gate: the stored entitlement, or the test build */
  const proActive = pro || BUILD.proFree;

  const scansLeft = useMemo(() => {
    if (proActive) return 999;
    return Math.max(0, brand.freeScansPerDay - rollQuota(quota).used);
  }, [proActive, quota]);

  const takeScan = useCallback(() => {
    if (proActive) return true;
    const { state, allowed } = consumeScan(quota, brand.freeScansPerDay);
    setQuota(state);
    return allowed;
  }, [proActive, quota]);

  const setPro = useCallback((v: boolean) => setProState(v), []);

  const refundScan = useCallback(() => {
    if (proActive) return;
    setQuota((q) => refundQuota(q));
  }, [proActive]);

  const togglePoseFavorite = useCallback((id: string) => {
    setFavoritePoses((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]));
  }, []);

  const setActivePose = useCallback((id: string | null) => setActivePoseId(id), []);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      photos,
      settings,
      favoritePoses,
      activePoseId,
      pro: proActive,
      quota,
      scansLeft,
      proActive,
      addPhoto,
      updatePhoto,
      deletePhoto,
      toggleFavorite,
      updateSettings,
      refundScan,
      eraseEverything,
      togglePoseFavorite,
      setActivePose,
      takeScan,
      setPro,
    }),
    [
      hydrated,
      photos,
      settings,
      favoritePoses,
      activePoseId,
      pro,
      quota,
      scansLeft,
      addPhoto,
      updatePhoto,
      deletePhoto,
      toggleFavorite,
      updateSettings,
      refundScan,
      eraseEverything,
      togglePoseFavorite,
      setActivePose,
      takeScan,
      setPro,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
