"use client";

import { useEffect } from "react";

import { request, type RequestError } from "@/shared/api/request";
import { appPath } from "@/shared/config/app-path";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";
import { screenBackgrounds, type ScreenBackgroundSlot, type ScreenBackgroundUrls } from "@/shared/config/screen-backgrounds";

import { useTabState } from "./tab-memory";
import { useContentRefresh } from "./use-content-refresh";

type BackgroundState = { status: "loading" } | { status: "ready"; image: string | null };

export function useScreenBackground(slot: ScreenBackgroundSlot, initialImage?: string | null) {
  const fallback = screenBackgrounds[slot].bundled;
  const storageKey = `matetis-screen-background:${slot}`;
  const [state, setState, remember] = useTabState<BackgroundState>(
    storageKey,
    initialImage !== undefined || isStaticPrototype ? { status: "ready", image: initialImage ?? fallback } : { status: "loading" },
  );

  useEffect(() => {
    if (isStaticPrototype || isDevelopment) return;
    const frame = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved !== null) setState((current) => current.status === "loading" ? { status: "ready", image: saved } : current);
      } catch {
        // При недоступном хранилище фон придёт с сервера.
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [setState, storageKey]);

  useContentRefresh(async (signal) => {
    let nextImage: string | null;
    try {
      const data = await request<ScreenBackgroundUrls>("/api/screen-backgrounds", { signal });
      nextImage = data[slot];
    } catch (error) {
      if (signal.aborted) return;
      const demo = isDevelopment && (error as RequestError).status === 401;
      setState((current) => current.status === "ready" && current.image !== null ? current : { status: "ready", image: demo ? fallback : null });
      return;
    }
    if (signal.aborted) return;
    if (isDevelopment) {
      setState({ status: "ready", image: nextImage });
      return;
    }
    // Текущий фон остаётся на экране. Новый скачиваем для следующего открытия вкладки.
    setState((current) => current.status === "ready" && current.image !== null ? current : { status: "ready", image: nextImage });
    try {
      if (nextImage === null) {
        localStorage.removeItem(storageKey);
      } else if (localStorage.getItem(storageKey) !== nextImage) {
        const picture = new Image();
        picture.src = appPath(nextImage);
        await picture.decode();
        if (signal.aborted) return;
        localStorage.setItem(storageKey, nextImage);
      }
      remember({ status: "ready", image: nextImage });
    } catch {
      // Если новый фон не загрузился, сохраняем прежний адрес для следующего открытия.
    }
  }, slot);

  return state.status === "ready" ? state.image ?? fallback : fallback;
}
