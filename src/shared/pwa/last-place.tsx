"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const STORAGE_KEY = "matetis-last-place";

/** Экран человека внутри приложения, не вход и не админка. */
function ownPlace(path: string): string | null {
  const pathname = path.split("?")[0];
  if (!pathname.startsWith("/") || pathname.startsWith("//") || path.includes("://")) return null;
  if (pathname === "/" || pathname === "/auth" || pathname.startsWith("/auth/")) return null;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return path;
}

/** Куда вернуть человека, когда значок открывает приложение заново. */
export function rememberedPlace(): string | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? ownPlace(saved) : null;
  } catch {
    return null;
  }
}

/** Запоминает открытый экран, чтобы следующий запуск с значка не начинался с нуля. */
export function RememberPlace() {
  const pathname = usePathname();

  useEffect(() => {
    const place = ownPlace(`${pathname}${window.location.search}`);
    if (!place) return;
    try {
      localStorage.setItem(STORAGE_KEY, place);
    } catch {
      // Хранилище недоступно – при следующем запуске откроем программу.
    }
  }, [pathname]);

  return null;
}
