import { appPath } from "@/shared/config/app-path";

export function inOfflineShell() {
  return typeof location !== "undefined" && location.pathname === appPath("/offline");
}

/** Даже при потере сети во время просмотра обычной страницы можно перейти в сохранённую программу. */
export function openOfflineScreen(path: string) {
  if (inOfflineShell()) {
    history.pushState(null, "", appPath("/offline") + "?path=" + encodeURIComponent(path));
    window.dispatchEvent(new Event("matetis-offline-navigation"));
    window.scrollTo(0, 0);
    return true;
  }
  if (!navigator.onLine && navigator.serviceWorker?.controller) {
    location.assign(appPath(path));
    return true;
  }
  return false;
}
