import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AspectId } from '../vision/types';
import type { Recipe } from '../develop/types';
import { starterRecipe } from '../develop/looks';
import { newId, readJson, writeJson } from '../lib/storage';
import { consumeScan, rollQuota, type QuotaState } from '../lib/quota';
import { brand } from '../brand';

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
};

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
      if (savedPhotos) setPhotos(savedPhotos);
      if (savedSettings) setSettings({ ...defaultSettings, ...savedSettings });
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
      void writeJson('photos', photos);
      void writeJson('settings', settings);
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

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const scansLeft = useMemo(() => {
    if (pro) return 999;
    return Math.max(0, brand.freeScansPerDay - rollQuota(quota).used);
  }, [pro, quota]);

  const takeScan = useCallback(() => {
    if (pro) return true;
    const { state, allowed } = consumeScan(quota, brand.freeScansPerDay);
    setQuota(state);
    return allowed;
  }, [pro, quota]);

  const setPro = useCallback((v: boolean) => setProState(v), []);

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
      pro,
      quota,
      scansLeft,
      addPhoto,
      updatePhoto,
      deletePhoto,
      toggleFavorite,
      updateSettings,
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
