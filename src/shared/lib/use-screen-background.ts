"use client";

import { useState } from "react";

import { request, type RequestError } from "@/shared/api/request";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";
import { screenBackgrounds, type ScreenBackgroundSlot, type ScreenBackgroundUrls } from "@/shared/config/screen-backgrounds";

import { useContentRefresh } from "./use-content-refresh";

export function useScreenBackground(slot: ScreenBackgroundSlot) {
  const fallback = screenBackgrounds[slot].bundled;
  const [image, setImage] = useState<string | null | undefined>(isStaticPrototype ? fallback : undefined);

  useContentRefresh(async (signal) => {
    try {
      const data = await request<ScreenBackgroundUrls>("/api/screen-backgrounds", { signal });
      if (!signal.aborted) setImage(data[slot] ?? fallback);
    } catch (error) {
      if (signal.aborted) return;
      const demo = isDevelopment && (error as RequestError).status === 401;
      setImage((current) => current ?? (demo ? fallback : null));
    }
  }, slot);

  return image;
}
