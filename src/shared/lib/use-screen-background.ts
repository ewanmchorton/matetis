"use client";

import { useState } from "react";

import { request } from "@/shared/api/request";
import { screenBackgrounds, type ScreenBackgroundSlot, type ScreenBackgroundUrls } from "@/shared/config/screen-backgrounds";

import { useContentRefresh } from "./use-content-refresh";

export function useScreenBackground(slot: ScreenBackgroundSlot) {
  const [image, setImage] = useState(screenBackgrounds[slot].bundled as string);
  useContentRefresh(async (signal) => {
    const data = await request<ScreenBackgroundUrls>("/api/screen-backgrounds", { signal });
    if (!signal.aborted) setImage(data[slot] ?? screenBackgrounds[slot].bundled);
  }, slot);
  return image;
}
