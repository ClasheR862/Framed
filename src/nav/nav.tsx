import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type Route =
  | { name: 'onboarding' }
  | { name: 'camera' }
  | { name: 'develop'; photoId: string }
  | { name: 'library' }
  | { name: 'poses' }
  | { name: 'settings' }
  | { name: 'pro'; from?: string };

type NavValue = {
  route: Route;
  stack: Route[];
  push: (r: Route) => void;
  replace: (r: Route) => void;
  back: () => void;
  canGoBack: boolean;
};

const NavContext = createContext<NavValue | null>(null);

export function NavProvider({ initial, children }: { initial: Route; children: React.ReactNode }) {
  const [stack, setStack] = useState<Route[]>([initial]);

  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  const value = useMemo<NavValue>(
    () => ({
      route: stack[stack.length - 1],
      stack,
      push,
      replace,
      back,
      canGoBack: stack.length > 1,
    }),
    [stack, push, replace, back],
  );

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): NavValue {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used inside <NavProvider>');
  return ctx;
}
