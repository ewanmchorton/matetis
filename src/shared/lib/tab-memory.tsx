"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { currentProgram, openMemberSnapshots, readSnapshot, snapshotOwnerKey, writeSnapshot } from "./member-snapshots";

const Owner = createContext<string | undefined>(undefined);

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

export function useTabPreparation() {
  const cache = useContext(TabCache);
  const owner = useContext(Owner);
  if (!cache || !owner) return null;
  return {
    read: <T,>(key: string) => (cache.get(key) as T | undefined) ?? readSnapshot<T>(owner, key),
    save: (key: string, value: unknown) => cache.set(key, value),
  };
}

/** Данные живут только в открытой части приложения с проверенным доступом. */
export function TabMemory({ children, owner, offline }: { children: ReactNode; owner?: string; offline?: boolean }) {
  const [cache] = useState(() => {
    const initial = new Map<string, unknown>();
    if (offline && owner) {
      for (const key of ["program", "together", "library", "profile", "journal"]) {
        const saved = readSnapshot(owner, key);
        if (saved) initial.set(key, saved);
      }
    }
    return initial;
  });
  useLayoutEffect(() => {
    if (!owner) return;
    if (!offline) openMemberSnapshots(owner);
    function changed(event: StorageEvent) {
      if (event.key === snapshotOwnerKey && event.newValue !== owner) window.location.reload();
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", restored);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", restored);
    };
  }, [owner, offline]);
  const [saves, setSaves] = useState<Save[]>([]);
  const writes = useRef(new Map<string, Promise<void>>());
  useLayoutEffect(() => {
    function beforeUpdate(event: Event) {
      if (offline || writes.current.size || saves.length) event.preventDefault();
    }
    window.addEventListener("matetis-before-update", beforeUpdate);
    return () => window.removeEventListener("matetis-before-update", beforeUpdate);
  }, [offline, saves]);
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
  return <Owner.Provider value={owner}><TabCache.Provider value={cache}><SaveContext.Provider value={save}>
    <PendingSaves.Provider value={saves.filter((task) => !task.failed).map((task) => task.key)}>
      {children}
    </PendingSaves.Provider>
    {failure && (
      <div role="alert" className="fixed inset-x-4 top-[var(--safe-top)] z-50 mx-auto max-w-sm rounded-2xl bg-background p-4 shadow">
        Не удалось сохранить изменения. <button onClick={() => save(failure.key, failure.write)}>Повторить</button>
      </div>
    )}
  </SaveContext.Provider></TabCache.Provider></Owner.Provider>;
}

export function useTabState<T extends { status: string }>(key: string, initial: T | (() => T)) {
  const cache = useContext(TabCache);
  const owner = useContext(Owner);
  const [state, setState] = useState<T>(() => {
    const saved = cache?.get(key) as T | undefined;
    if (saved && (key !== "program" || !owner || currentProgram(saved, owner))) return saved;
    return typeof initial === "function" ? initial() : initial;
  });
  useLayoutEffect(() => {
    if (!owner) return;
    const frame = requestAnimationFrame(() => {
      const saved = readSnapshot<T>(owner, key);
      if (saved) setState(current => current.status === "loading" ? saved : current);
    });
    return () => cancelAnimationFrame(frame);
  }, [key, owner]);
  const accept = useCallback((value: T) => {
    if (owner) writeSnapshot(owner, key, value);
    setState(current => JSON.stringify(current) === JSON.stringify(value) ? current : value);
  }, [key, owner]);

  const remember = useCallback((value: T) => {
    if (value.status === "ready") cache?.set(key, value);
    else cache?.delete(key);
  }, [cache, key]);
  useEffect(() => {
    remember(state);
    if (owner && (state.status === "error" || state.status === "signed-out")) writeSnapshot(owner, key, state);
  }, [remember, state, owner, key]);

  return [state, setState, remember, accept] as const;
}
