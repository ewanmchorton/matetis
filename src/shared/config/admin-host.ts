import { headers } from "next/headers";

import { isStaticPrototype } from "@/shared/config/env";

/** Запрос открыт на admin.<домен>. В строке адреса нет /app/admin: его добавляет только сервер. */
export async function isAdminHost(): Promise<boolean> {
  // На GitHub Pages запроса нет: страницы собираются заранее, отдельного адреса админки там нет.
  if (isStaticPrototype) return false;
  const list = await headers();
  const raw = list.get("x-forwarded-host") ?? list.get("host") ?? "";
  const host = raw.split(",")[0]?.trim().split(":")[0] ?? "";
  return host.startsWith("admin.");
}
