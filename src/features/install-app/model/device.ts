import { appPath } from "@/shared/config/app-path";

/**
 * Какое устройство у человека – от этого зависит инструкция по установке.
 * inApp – браузер внутри Telegram, Instagram и других приложений: установить оттуда нельзя.
 */
export type Device = "iphone" | "android" | "inApp" | "other";

export function detectDevice(userAgent: string, maxTouchPoints = 0): Device {
  // iPad с новой iOS представляется Mac, отличаем его по сенсорному экрану.
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (ios) {
    // Системное окно внутри приложения может представить ту же строку, что и Safari.
    const safari = /Version\/[\d.]+.*Safari\/[\d.]+/.test(userAgent);
    const mobileBrowser = /(?:CriOS|FxiOS|EdgiOS|OPiOS)\//.test(userAgent);
    return safari || mobileBrowser ? "iphone" : "inApp";
  }
  if (/Instagram|FBAN|FBAV|Telegram|Viber|VKClient|Line\/|; wv\)/i.test(userAgent)) return "inApp";
  if (/Android/.test(userAgent)) return "android";
  return "other";
}

/**
 * Ссылка, которая открывает текущую страницу в обычном браузере из встроенного.
 * Android понимает intent-ссылку на Chrome, iPhone – схему Safari. Не везде срабатывает,
 * поэтому рядом всегда есть инструкция «меню → Открыть в браузере».
 */
export function openInBrowserUrl(device: "android" | "iphone", url: URL): string | null {
  if (device === "android") {
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.replace(":", "")};package=com.android.chrome;end`;
  }
  return url.protocol === "https:" ? `x-safari-${url.href}` : null;
}


export const browserMenuHelp = "Если кнопка не сработала, откройте меню ⋯ и выберите внешний браузер.";

export function installHandoff() {
  const phone = /Android/i.test(navigator.userAgent) ? "android" : "iphone";
  // Локальный HTTP не открывается через схему Safari. Для локального предпросмотра
  // проверяем переход на уже опубликованной HTTPS-странице тестового прототипа.
  const previewSafari = process.env.NODE_ENV === "development" && phone === "iphone" &&
    location.protocol === "http:";
  const url = previewSafari ? new URL("https://ewanmchorton.github.io/matetis/install/") : new URL(appPath("/onboarding/?step=install"), window.location.origin);
  if (phone === "iphone" && !previewSafari) url.searchParams.set("help", "install");
  return { browser: phone === "android" ? "Chrome" : "Safari", href: openInBrowserUrl(phone, url) };
}
