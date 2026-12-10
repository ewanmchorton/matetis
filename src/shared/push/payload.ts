// Текст уведомления, который понимает и iPhone, и обычный браузер.
// iPhone с 18.4 показывает notification сам и не запускает служебный сценарий,
// если сообщение собрано по правилам Declarative Web Push (web_push: 8030).
// Относительный адрес iPhone выбрасывает целиком, поэтому navigate и значок – полные.

import { appPath } from "@/shared/config/app-path";

export type PushContent = { title: string; body: string; url: string; icon?: string; topic?: string; receiptId?: string };

type DeclarativeNotification = {
  title: string;
  body: string;
  navigate: string;
  icon: string;
  lang: "ru";
  dir: "auto";
  silent: false;
  /** false – телефон показывает это сообщение сам и не отдаёт его старому сценарию, который может его затереть. */
  mutable: false;
};

export type PushPayload = {
  receiptId?: string;
  web_push: 8030;
  mutable: false;
  notification: DeclarativeNotification;
  title: string;
  body: string;
  url: string;
  icon: string;
};

/** Полный адрес страницы или значка. Уже полный адрес не меняется. */
function absolute(base: string, path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const root = new URL(base);
  const inside = path.startsWith("/") ? path : `/${path}`;
  return new URL(appPath(inside, root.pathname.replace(/\/$/, "")), root.origin).href;
}

/**
 * Собрать уведомление.
 * base – адрес приложения с префиксом, например https://matetis.ru/app.
 */
export function pushPayload(message: PushContent, base: string): PushPayload {
  const url = absolute(base, message.url);
  const icon = absolute(base, message.icon || "icon-192.png");
  const target = new URL(url);
  if (message.topic === "phrase") {
    target.searchParams.set("quote", Buffer.from(message.body, "utf8").toString("base64url"));
  }
  const notification: DeclarativeNotification = {
    title: message.title,
    body: message.body,
    navigate: target.href,
    icon,
    lang: "ru",
    dir: "auto",
    silent: false,
    mutable: false,
  };
  return {
    ...(message.receiptId ? { receiptId: message.receiptId } : {}),
    web_push: 8030,
    mutable: false,
    notification,
    title: message.title,
    body: message.body,
    url,
    icon,
  };
}
