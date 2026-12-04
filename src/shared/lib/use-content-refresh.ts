"use client";

import { useEffect, useEffectEvent } from "react";

import { appPath } from "@/shared/config/app-path";
import { isStaticPrototype } from "@/shared/config/env";

/** Получаем новый контент при открытии экрана, переподключении и сохранении в админке. */
export function useContentRefresh(load: (signal: AbortSignal) => Promise<void>, scope: string) {
  const refresh = useEffectEvent(load);

  useEffect(() => {
    if (isStaticPrototype) return;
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
      let received = false;
      const onReady = () => {
        received = true;
        run();
      };
      connection.addEventListener("ready", onReady);
      connection.addEventListener("change", run);
      connection.addEventListener("error", () => {
        // Если поток не открылся, сам экран всё равно должен получить начальные данные.
        if (!received) {
          received = true;
          run();
        }
      });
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
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", disconnect);
    window.addEventListener("pageshow", connect);
    return () => {
      disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", disconnect);
      window.removeEventListener("pageshow", connect);
    };
  }, [scope]);
}
