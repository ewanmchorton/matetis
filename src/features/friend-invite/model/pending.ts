"use client";

import { request } from "@/shared/api/request";

// Код из ссылки-приглашения хранится в браузере, пока человек входит.
// Telegram-вход возвращает в ту же вкладку, поэтому код не теряется.
const KEY = "matetis:invite";

export function rememberInvite(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // Приватный режим без хранилища: дружба просто не запишется, вход всё равно работает.
  }
}

/**
 * После входа: если человек пришёл по приглашению, становится другом пригласившего.
 * Ошибку не показываем: вход важнее, а приглашение можно открыть заново.
 */
export async function claimRememberedInvite(): Promise<void> {
  let code: string | null = null;
  try {
    code = localStorage.getItem(KEY);
  } catch {
    return;
  }
  if (!code) return;
  try {
    await request("/api/invite", { method: "POST", body: JSON.stringify({ code }) });
    localStorage.removeItem(KEY);
  } catch (error) {
    if ((error as { status?: number }).status !== 401) localStorage.removeItem(KEY);
  }
}
