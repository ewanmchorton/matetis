import { redirect } from "next/navigation";

import type { MyAccess } from "@/entities/access";
import { getMyAccess } from "@/entities/access/server";
import { getCurrentUser } from "@/shared/auth/session";
import { isDevelopment } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { asJson } from "@/shared/lib/as-json";
import { firstLoad } from "@/shared/lib/first-load";

/**
 * Доступ к платным экранам узнаём на сервере, до отправки страницы: телефон не ждёт отдельного запроса,
 * а без доступа сразу уходит куда нужно. null – решает браузер: переход внутри приложения,
 * GitHub Pages, разработка без входа.
 */
export async function tabAccess(): Promise<MyAccess | null> {
  if (!(await firstLoad())) return null;
  const user = await getCurrentUser();
  if (!user) {
    if (isDevelopment) return null;
    redirect(routes.auth);
  }
  const access = asJson<MyAccess>(await getMyAccess(user));
  if (access.status.kind === "request" || access.status.kind === "scheduled") redirect(routes.typeResult);
  // Имя спрашивает тест, поэтому пустое имя – первый вход: сначала знакомство с приложением.
  if (access.status.kind === "none") redirect(user.name ? routes.typeTest : routes.onboarding);
  return access;
}
