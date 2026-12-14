import { appPath } from "@/shared/config/app-path";
import { inOfflineShell } from "./offline-navigation";

const lastAttempt = "matetis:app-update";

export function tryAppUpdate(current: string | undefined, target: string | undefined) {
  if (!current || !target || current === target || !navigator.onLine || document.visibilityState !== "visible") return;
  // Перезагружаем только программу. В дневнике, читалке и практике остаёмся на текущем экране.
  if (location.pathname.replace(/\/$/, "") !== appPath("/program") || inOfflineShell()) return;
  if (document.querySelector('iframe, [role="dialog"], [role="alert"], textarea, [contenteditable="true"]')) return;
  for (const media of document.querySelectorAll<HTMLMediaElement>("audio,video")) {
    if (!media.ended && (!media.paused || media.currentTime > 0)) return;
  }
  if (!window.dispatchEvent(new Event("matetis-before-update", { cancelable: true }))) return;
  try {
    // Если при перезагрузке снова пришла прежняя страница, не зацикливаемся.
    const key = current + ":" + target;
    const last = sessionStorage.getItem(lastAttempt);
    if (last?.startsWith(key + "@") && Date.now() - Number(last.slice(key.length + 1)) < 300_000) return;
    sessionStorage.setItem(lastAttempt, key + "@" + Date.now());
  } catch {
    // Без защиты от повторов дождёмся обычного запуска.
    return;
  }
  location.reload();
}
