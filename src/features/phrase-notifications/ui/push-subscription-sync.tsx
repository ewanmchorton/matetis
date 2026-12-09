"use client";

import { useEffect } from "react";
import { syncGrantedSubscription } from "../model/device";

export function PushSubscriptionSync({ userId }: { userId: string }) {
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function sync() {
      if (document.visibilityState !== "visible" || !navigator.onLine || running) return;
      running = true;
      try {
        await syncGrantedSubscription(userId, controller.signal);
      } catch {
        // Следующее открытие приложения или восстановление сети повторит попытку.
      } finally {
        running = false;
      }
    }
    void sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [userId]);
  return null;
}
