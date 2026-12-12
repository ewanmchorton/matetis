"use client";

import { useEffect, useEffectEvent } from "react";

import { inOfflineShell } from "@/shared/pwa/offline-navigation";
import { appPath } from "@/shared/config/app-path";
import { isStaticPrototype } from "@/shared/config/env";

/** Получаем новый контент при открытии экрана, переподключении и сохранении в админке. */
export function useContentRefresh(load: (signal: AbortSignal) => Promise<void>, scope: string) {
  const refresh = useEffectEvent(load);

  useEffect(() => {
    if (isStaticPrototype || inOfflineShell()) return;
    let active: AbortController | null = null;
    let source: EventSource | null = null;
    let queued = false;

    function run() {
      if (document.visibilityState !== "visible") return;
      if (active) {
        queued = true;
        return;
      }
      const request = new AbortController();
      active = request;
      void refresh(request.signal).catch(() => undefined).finally(() => {
        if (active !== request) return;
        active = null;
        if (queued) {
          queued = false;
          run();
        }
      });
    }

    function connect() {
      if (document.visibilityState !== "visible" || source) return;
      const connection = new EventSource(appPath("/api/content-events"));
      source = connection;
      run();
      connection.addEventListener("change", run);
      // После разрыва связи при следующем подключении сверяем пропущенные изменения.
      connection.addEventListener("error", () => connection.addEventListener("ready", run, { once: true }));
    }

    function disconnect() {
      source?.close();
      source = null;
      active?.abort();
      active = null;
      queued = false;
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") connect();
      else disconnect();
    }

    connect();
    window.addEventListener("matetis-content-saved", run);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", disconnect);
    window.addEventListener("pageshow", connect);
    return () => {
      disconnect();
      window.removeEventListener("matetis-content-saved", run);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pageshow", connect);
    };
  }, [scope]);
}
