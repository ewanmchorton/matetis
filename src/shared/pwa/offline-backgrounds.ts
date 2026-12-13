import { appPath } from "@/shared/config/app-path";
import { offlineMember } from "@/shared/lib/member-snapshots";

export const seasonCache = "matetis-season-v1";

// В адресе уже есть идентификатор файла или версия. Не заменяем старую копию при сбое сети.
export async function saveBackground(owner: string, path: string, signal: AbortSignal) {
  if (!/^\/api\/(?:element-image\/[a-f0-9-]{36}|screen-backgrounds\/[a-z]+-(?:profile|together)\?v=(?:old-)?\d+(?:\.\d+)?)$/.test(path)) return;
  const url = appPath(path);
  const cache = await caches.open(seasonCache);
  if (signal.aborted || offlineMember()?.owner !== owner) return;
  if (await cache.match(url)) return true;
  const response = await fetch(url, { signal, priority: "low" });
  if (response.status !== 200 || response.redirected || !response.headers.get("content-type")?.startsWith("image/")) return;
  if (signal.aborted || offlineMember()?.owner !== owner) return;
  await cache.put(url, response);
  const keys = await cache.keys();
  for (const old of keys.slice(0, -64)) await cache.delete(old);
  return true;
}
