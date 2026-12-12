import { appPath } from "@/shared/config/app-path";

export const offlinePath = appPath("/offline");
const cacheName = "matetis-offline-shell-v1";

/** Копируем только общую страницу без cookie. Сначала все ресурсы, затем HTML. */
export async function prepareOfflineShell() {
  if (!("caches" in window) || !("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.ready;
  if (navigator.locks) await navigator.locks.request(cacheName, updateShell);
  else await updateShell();
}

async function updateShell() {
  const cache = await caches.open(cacheName);
  const page = await fetch(offlinePath, { credentials: "omit", cache: "no-cache", redirect: "error", priority: "low" });
  if (!page.ok || !page.headers.get("content-type")?.includes("text/html")) return;
  const html = await page.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (!doc.querySelector("[data-offline-shell]")) return;
  const assets = new Set<string>();
  for (const node of doc.querySelectorAll("script[src],link[rel=stylesheet],link[rel=preload]")) {
    const url = new URL(node.getAttribute("src") ?? node.getAttribute("href") ?? "", location.origin);
    if (url.origin === location.origin && url.pathname.startsWith(appPath("/_next/static/"))) assets.add(url.href);
  }
  if (!assets.size) return;
  const queue = [...assets];
  async function load() {
    for (let url = queue.pop(); url; url = queue.pop()) {
      if (await cache.match(url)) continue;
      const response = await fetch(url, { priority: "low" });
      if (!response.ok || response.redirected || response.headers.get("content-type")?.includes("text/html")) {
        throw new Error("Не удалось сохранить приложение");
      }
      await cache.put(url, response);
    }
  }
  await Promise.all([load(), load()]);
  await cache.put(offlinePath, new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  for (const old of await cache.keys()) {
    if (new URL(old.url).pathname.startsWith(appPath("/_next/static/")) && !assets.has(old.url)) await cache.delete(old);
  }
}
