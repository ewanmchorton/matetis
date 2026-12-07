"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

const TabCache = createContext<Map<string, unknown> | null>(null);

/** Данные живут только в открытой части приложения с проверенным доступом. */
export function TabMemory({ children }: { children: ReactNode }) {
  const [cache] = useState(() => new Map<string, unknown>());
  return <TabCache.Provider value={cache}>{children}</TabCache.Provider>;
}

export function useTabState<T extends { status: string }>(key: string, initial: T) {
  const cache = useContext(TabCache);
  const [state, setState] = useState<T>(() => (cache?.get(key) as T | undefined) ?? initial);

  const remember = useCallback((value: T) => {
    if (value.status === "ready") cache?.set(key, value);
    else cache?.delete(key);
  }, [cache, key]);
  useEffect(() => remember(state), [remember, state]);

  return [state, setState, remember] as const;
}
