"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { routes } from "@/shared/config/routes";
import { prefetchProfile } from "@/views/profile";
import { prefetchProgram } from "@/views/program";

/**
 * Первая открытая вкладка запрашивает свои данные сразу, вместе с проверкой доступа.
 * Иначе экран ждёт ответ о доступе и только потом начинает свои запросы.
 */
export function PrefetchTab() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === routes.program) prefetchProgram();
    if (pathname === routes.profile) prefetchProfile();
    // Только при открытии: дальше вкладки грузятся сами, доступ уже известен.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
