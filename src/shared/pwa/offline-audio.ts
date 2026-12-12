"use client";

import { useEffect, useState } from "react";
import { offlineMember } from "@/shared/lib/member-snapshots";
import { inOfflineShell } from "./offline-navigation";

const pending = new Map<string, Promise<void>>();

/** Адрес с версией неизменяем. Сохраняем полную запись после проверки доступа. */
export async function saveAudio(owner: string, src: string) {
  if (!("caches" in window) || !navigator.onLine || offlineMember()?.owner !== owner) return;
  const name = "matetis-audio-v1-" + owner;
  const key = name + ":" + src;
  if (pending.has(key)) return pending.get(key);
  const task = (async () => {
    const cache = await caches.open(name);
    if (await cache.match(src)) return;
    const response = await fetch(src, { priority: "low" });
    if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("audio/")) return;
    const blob = await response.blob();
    if (!blob.size || offlineMember()?.owner !== owner) return;
    await cache.put(src, new Response(blob));
    const pathname = new URL(src, location.origin).pathname;
    for (const old of await cache.keys()) {
      if (new URL(old.url).pathname === pathname && old.url !== new URL(src, location.origin).href) await cache.delete(old);
    }
  })();
  pending.set(key, task);
  try {
    await task;
  } finally {
    pending.delete(key);
  }
}

/** Blob позволяет штатному плееру перематывать запись без сетевых запросов по диапазонам. */
export function useOfflineAudio(src?: string) {
  const [saved, setSaved] = useState<{ src: string; url: string }>();
  useEffect(() => {
    if (!src || !("caches" in window)) return;
    let active = true;
    let url: string | undefined;
    async function restore(source: string) {
      if (url || (!inOfflineShell() && navigator.onLine)) return;
      const member = offlineMember();
      if (!member) return;
      const response = await caches.match(source, { cacheName: "matetis-audio-v1-" + member.owner });
      const blob = await response?.blob();
      if (!active || url || !blob || member.owner !== offlineMember()?.owner) return;
      url = URL.createObjectURL(blob);
      setSaved({ src: source, url });
    }
    const load = () => void restore(src).catch(() => undefined);
    load();
    window.addEventListener("offline", load);
    return () => {
      active = false;
      window.removeEventListener("offline", load);
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);
  if (saved && saved.src === src) return saved.url;
  return inOfflineShell() ? undefined : src;
}
