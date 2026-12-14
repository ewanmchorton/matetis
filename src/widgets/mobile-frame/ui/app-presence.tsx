"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { request } from "@/shared/api/request";
import { tryAppUpdate } from "@/shared/pwa/app-update";

/** Как часто сообщать серверу, что приложение всё ещё открыто. */
const PING_MS = 2 * 60 * 1000;

/** Пока человек в приложении, сервер не присылает напоминания о практиках. Фраза дня приходит всё равно. */
export function AppPresence() {
  const pathname = usePathname();
  const current = process.env.NEXT_PUBLIC_APP_BUILD;
  const pending = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (pending.current) tryAppUpdate(current, pending.current);
  }, [pathname, current]);

  useEffect(() => {
    let active = true;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      void request<{ build?: string }>("/api/presence", { method: "POST" }).then(({ build }) => {
        if (!active) return;
        pending.current = build;
        tryAppUpdate(current, build);
      }).catch(() => undefined);
    };
    ping();
    const timer = window.setInterval(ping, PING_MS);
    document.addEventListener("visibilitychange", ping);
    window.addEventListener("online", ping);
    return () => {
      active = false;
      window.removeEventListener("online", ping);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [current]);
  return null;
}
