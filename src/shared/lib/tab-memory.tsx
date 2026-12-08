"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Save = { key: string; resource: string; write: () => Promise<void>; failed: boolean };
const PendingSaves = createContext<readonly string[]>([]);
export function usePendingSaves() {
  return useContext(PendingSaves);
}

const SaveContext = createContext<((key: string, write: Save["write"]) => void) | null>(null);
export function useBackgroundSave() {
  const save = useContext(SaveContext);
  if (!save) throw new Error("Missing member layout");
  return save;
}

export function useRemembered<T>(key: string) {
  return useContext(TabCache)?.get(key) as T | undefined;
}

const TabCache = createContext<Map<string, unknown> | null>(null);

/** Данные живут только в открытой части приложения с проверенным доступом. */
export function TabMemory({ children }: { children: ReactNode }) {
  const [cache] = useState(() => new Map<string, unknown>());
  const [saves, setSaves] = useState<Save[]>([]);
  const writes = useRef(new Map<string, Promise<void>>());
  function save(key: string, write: Save["write"]) {
    const resource = key.replace(/^(done|note):/, "practice:");
    const task = { key, resource, write, failed: false };
    setSaves((items) => [...items.filter((item) => item.resource !== resource), task]);
    const previous = writes.current.get(resource) ?? Promise.resolve();
    const operation = previous.then(write, write);
    writes.current.set(resource, operation);
    void operation.then(() => {
      setSaves((items) => items.filter((item) => item !== task));
      window.dispatchEvent(new Event("matetis-content-saved"));
    }).catch(() => {
      setSaves((items) => items.map((item) => item === task ? { ...task, failed: true } : item));
    }).finally(() => {
      if (writes.current.get(resource) === operation) writes.current.delete(resource);
    });
  }
  const failure = saves.find((task) => task.failed);
  return <TabCache.Provider value={cache}><SaveContext.Provider value={save}>
    <PendingSaves.Provider value={saves.filter((task) => !task.failed).map((task) => task.key)}>
      {children}
    </PendingSaves.Provider>
    {failure && (
      <div role="alert" className="fixed inset-x-4 top-[var(--safe-top)] z-50 mx-auto max-w-sm rounded-2xl bg-background p-4 shadow">
        Не удалось сохранить изменения. <button onClick={() => save(failure.key, failure.write)}>Повторить</button>
      </div>
    )}
  </SaveContext.Provider></TabCache.Provider>;
}

export function useTabState<T extends { status: string }>(key: string, initial: T | (() => T)) {
  const cache = useContext(TabCache);
  const [state, setState] = useState<T>(() => (cache?.get(key) as T | undefined) ?? (typeof initial === "function" ? initial() : initial));

  const remember = useCallback((value: T) => {
    if (value.status === "ready") cache?.set(key, value);
    else cache?.delete(key);
  }, [cache, key]);
  useEffect(() => remember(state), [remember, state]);

  return [state, setState, remember] as const;
}
