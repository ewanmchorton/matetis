"use client";

import { useEffect } from "react";

import { request } from "@/shared/api/request";

/** Как часто сообщать серверу, что приложение всё ещё открыто. */
const PING_MS = 2 * 60 * 1000;

/** Пока человек в приложении, сервер не присылает напоминания о практиках. Фраза дня приходит всё равно. */
export function AppPresence() {
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      void request("/api/presence", { method: "POST" }).catch(() => undefined);
    };
    ping();
    const timer = window.setInterval(ping, PING_MS);
    document.addEventListener("visibilitychange", ping);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  return null;
}
