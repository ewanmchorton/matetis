import { appPath } from "@/shared/config/app-path";

export function savedPath(url: URL | Location | HTMLAnchorElement) {
  const path = url.pathname.slice(appPath("/").length - 1).replace(/\/$/, "");
  return path === "/library/element" && new URLSearchParams(url.search).get("from") === "program"
    ? "/library/element?from=program" : path;
}

export function inOfflineShell() {
  return typeof location !== "undefined" && (location.pathname === appPath("/offline") ||
    (typeof document !== "undefined" && Boolean(document.querySelector?.("[data-offline-shell]"))));
}

/** Даже при потере сети во время просмотра обычной страницы можно перейти в сохранённую программу. */
export function openOfflineScreen(path: string) {
  if (inOfflineShell()) {
    history.pushState(null, "", appPath("/offline") + "?path=" + encodeURIComponent(path));
    window.dispatchEvent(new Event("matetis-offline-navigation"));
    return true;
  }
  if (typeof window !== "undefined" && navigator.onLine === false) {
    const event = new CustomEvent("matetis-open-saved", { detail: path, cancelable: true });
    if (!window.dispatchEvent(event)) return true;
    if (!navigator.serviceWorker?.controller) return false;
    location.assign(appPath("/offline") + "?path=" + encodeURIComponent(path));
    return true;
  }
  return false;
}
