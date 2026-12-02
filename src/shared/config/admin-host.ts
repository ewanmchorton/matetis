import { headers } from "next/headers";

/** Запрос открыт на admin.<домен>. В строке адреса нет /app/admin: его добавляет только сервер. */
export async function isAdminHost(): Promise<boolean> {
  const list = await headers();
  const raw = list.get("x-forwarded-host") ?? list.get("host") ?? "";
  const host = raw.split(",")[0]?.trim().split(":")[0] ?? "";
  return host.startsWith("admin.");
}
