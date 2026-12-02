// Отправка уведомления на устройство через службу уведомлений браузера (web-push). Только серверный код.
// Ключи – VAPID_* в .env.local (см. .env.example).
import webpush from "web-push";

import { pushPayload } from "./payload";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

/** Что покажет телефон. url – что открыть по нажатию. topic – чтобы повтор того же напоминания заменил предыдущее. */
export type PushMessage = { title: string; body: string; url: string; icon?: string; topic?: string };

/** Адрес приложения, как его открывает человек. На сервере это https://matetis.ru/app. */
export function appPublicBase(): string {
  const origin = (process.env.BETTER_AUTH_URL || "https://matetis.ru").replace(/\/$/, "");
  const configured = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const base = configured || (origin === "https://matetis.ru" ? "/app" : "");
  return `${origin}${base}`;
}

let configured = false;

/** Ключи для браузера: им он подписывается на уведомления. null – ключи не заданы. */
export function getPushPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

/**
 * Отправить уведомление. "gone" – устройство отписалось или подписка устарела: её надо удалить.
 * Без ключей ничего не отправляет.
 */
export async function sendPush(target: PushTarget, message: PushMessage): Promise<"sent" | "gone" | "skipped"> {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return "skipped";
  if (!configured) {
    // iPhone не принимает адрес вида …@….local: отвечает «плохой ключ» и уведомление не показывает.
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "https://matetis.ru", publicKey, privateKey);
    configured = true;
  }
  try {
    // high – iPhone показывает сразу. Обычная срочность он может отложить надолго и человек решит, что ничего не пришло.
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(pushPayload(message, appPublicBase())),
      { urgency: "high", TTL: 12 * 60 * 60, ...(message.topic ? { topic: message.topic } : {}) },
    );
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    throw error;
  }
}
