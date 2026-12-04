"use client";

import { useEffect, useEffectEvent } from "react";

import { isStaticPrototype } from "@/shared/config/env";

const refreshInterval = 30_000;

/** Пока экран открыт, берём свежий контент. В фоне запросы прекращаются. */
export function useContentRefresh(load: (signal: AbortSignal) => Promise<void>, scope: string, immediate = true) {
  const refresh = useEffectEvent(load);

  useEffect(() => {
    if (isStaticPrototype) return;
    let active: AbortController | null = null;

    function run() {
      if (document.visibilityState !== "visible" || active) return;
      const request = new AbortController();
      active = request;
      void refresh(request.signal).catch(() => undefined).finally(() => {
        if (active === request) active = null;
      });
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") run();
      else {
        active?.abort();
        active = null;
      }
    }

    if (immediate) run();
    const timer = window.setInterval(run, refreshInterval);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", run);
    window.addEventListener("online", run);
    window.addEventListener("pageshow", run);
    return () => {
      active?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", run);
      window.removeEventListener("online", run);
      window.removeEventListener("pageshow", run);
    };
  }, [scope, immediate]);
}
