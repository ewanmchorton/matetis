"use client";

import { detectDevice } from "@/features/install-app/model/device";
import { openedFromHomeScreen } from "@/features/install-app/model/install-prompt";
import { request } from "@/shared/api/request";
import { currentSubscription, pushSupported, subscribeDevice } from "@/shared/push/browser";

/** На iPhone уведомление доходит только в приложение с экрана «Домой», не из вкладки Safari. */
function iphoneOutsideApp() {
  return detectDevice(navigator.userAgent, navigator.maxTouchPoints) === "iphone" && !openedFromHomeScreen();
}

/**
 * Можно ли прислать фразу дня на этот телефон.
 * unsupported – браузер не умеет (на iPhone – пока приложение не добавлено на «Домой»),
 * denied – человек запретил уведомления в настройках телефона, off – ещё не разрешал, on – подписан.
 */
export type DeviceState = "checking" | "unsupported" | "denied" | "off" | "on";

export async function readDeviceState(): Promise<Exclude<DeviceState, "checking">> {
  if (!pushSupported() || iphoneOutsideApp()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    return (await currentSubscription()) ? "on" : "off";
  } catch {
    return "off";
  }
}

export type PushInfo = { publicKey: string | null; phraseNotifications: boolean; remindersEnabled: boolean };

export function readPushInfo() {
  return request<PushInfo>("/api/push");
}

/**
 * Попросить разрешение и подписать телефон. Вызывать только по нажатию кнопки:
 * иначе телефон не покажет запрос. Вместе с подпиской сохраняется часовой пояс телефона.
 */
export async function enableOnDevice(): Promise<Exclude<DeviceState, "checking">> {
  if (iphoneOutsideApp()) {
    throw new Error("На iPhone откройте МАТЭТИС с иконки на экране «Домой» и включите уведомления там");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const { publicKey } = await readPushInfo();
  if (!publicKey) throw new Error("Уведомления пока не настроены на сервере");
  const subscription = await subscribeDevice(publicKey);
  await request("/api/push", {
    method: "POST",
    body: JSON.stringify({ ...subscription.toJSON(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  });
  return "on";
}

/** Обновляем привязку только после уже выданного разрешения телефона. */
export async function syncGrantedSubscription(userId: string, signal: AbortSignal) {
  if (!pushSupported() || iphoneOutsideApp() || Notification.permission !== "granted") return;
  const info = await readPushInfo();
  if (!info.remindersEnabled || !info.publicKey || signal.aborted) return;
  const subscription = await currentSubscription() ?? await subscribeDevice(info.publicKey);
  if (!signal.aborted) await request("/api/push", {
    method: "POST",
    body: JSON.stringify({ ...subscription.toJSON(), syncFor: userId }),
    signal,
  });
}
