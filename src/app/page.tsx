"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { authClient } from "@/shared/auth/client";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { rememberedPlace } from "@/shared/pwa/last-place";
import { routeAfterSignIn } from "@/views/auth";

/**
 * Значок на Android открывает этот адрес, если приложение было закрыто.
 * Вошедшего возвращаем на последний экран, а не на вход.
 */
export default function Home() {
  const router = useRouter();

  useEffect(() => {
    if (isStaticPrototype) return router.replace(routes.auth);
    void authClient
      .getSession()
      .then(async ({ data }) => {
        if (!data) return router.replace(routes.auth);
        router.replace(rememberedPlace() ?? (await routeAfterSignIn(data.user.name)));
      })
      .catch(() => router.replace(routes.auth));
  }, [router]);

  return null;
}
