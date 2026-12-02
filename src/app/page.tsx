"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { authClient } from "@/shared/auth/client";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { routeAfterSignIn } from "@/views/auth";

/** С значка на экране «Домой» вошедший человек сразу попадает к себе, без экрана входа. */
export default function Home() {
  const router = useRouter();

  useEffect(() => {
    if (isStaticPrototype) return router.replace(routes.auth);
    void authClient
      .getSession()
      .then(async ({ data }) => router.replace(data ? await routeAfterSignIn(data.user.name) : routes.auth))
      .catch(() => router.replace(routes.auth));
  }, [router]);

  return null;
}
