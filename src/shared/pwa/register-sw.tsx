"use client";

import { appPath } from "@/shared/config/app-path";
import { openedFromHomeScreen } from "@/features/install-app/model/install-prompt";
import { useEffect } from "react";

/** Регистрация service worker, чтобы сайт можно было поставить на экран «Домой». */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // На admin.домен сценарий лежит в корне: иначе значок открывает длинный адрес /app/admin.
    const onAdminHost = window.location.hostname.startsWith("admin.");
    const script = onAdminHost ? "/sw.js" : appPath("/sw.js");
    const registered = navigator.serviceWorker.register(script);
    if (onAdminHost) {
      void registered.then(async (registration) => {
        const all = await navigator.serviceWorker.getRegistrations();
        await Promise.all(all.filter((item) => item.scope !== registration.scope).map((item) => item.unregister()));
      });
      return;
    }
    const hero = process.env.NEXT_PUBLIC_LAUNCH_SPIRIT_VERSION;
    if (!hero) return;
    const versions: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_BACKGROUND_VERSIONS ?? "{}");
    let active = true;
    async function prepare(all: boolean) {
      try {
        await registered;
        const registration = await navigator.serviceWorker.ready;
        if (!active) return;
        const files = Object.entries(versions).filter(([file]) => all || file === "04_earth_01_program.webp");
        registration.active?.postMessage({
          type: "prepare-launch-images",
          paths: [`character/launch-spirit-v1.webp?v=${hero}`, ...files.map(([file, version]) => `backgrounds/${file}?v=${version}`)],
        });
        if (all) {
          // Аватары нужны даже при первом открытии профиля и «Вместе» без сети.
          const design: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_DESIGN_VERSIONS ?? "{}");
          const paths = Object.entries(design)
            .filter(([file]) => /^\/(merkaba|character)\//.test(file) && !file.includes("launch-spirit"))
            .map(([file, version]) => file.slice(1) + "?v=" + version);
          registration.active?.postMessage({ type: "prepare-launch-images", paths });
        }
      } catch {
        // Обычная загрузка картинок остаётся доступной при отключённом хранилище.
      }
    }
    const installed = () => void prepare(true);
    const loaded = () => void prepare(openedFromHomeScreen());
    // При обновлении первый запрос может принять старый обработчик без поддержки аватаров.
    navigator.serviceWorker.addEventListener("controllerchange", loaded);
    window.addEventListener("appinstalled", installed);
    if (document.readyState === "complete") loaded();
    else window.addEventListener("load", loaded, { once: true });
    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener("controllerchange", loaded);
      window.removeEventListener("load", loaded);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  return null;
}
