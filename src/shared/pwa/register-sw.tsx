"use client";

import { appPath } from "@/shared/config/app-path";
import { useEffect } from "react";

/** Регистрация service worker, чтобы сайт можно было поставить на экран «Домой». */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // На admin.домен сценарий лежит в корне: иначе значок открывает длинный адрес /app/admin.
    const onAdminHost = window.location.hostname.startsWith("admin.");
    const script = onAdminHost ? "/sw.js" : appPath("/sw.js");
    void navigator.serviceWorker.register(script).then(async (registration) => {
      if (!onAdminHost) return;
      const all = await navigator.serviceWorker.getRegistrations();
      await Promise.all(all.filter((item) => item.scope !== registration.scope).map((item) => item.unregister()));
    });
  }, []);

  return null;
}
