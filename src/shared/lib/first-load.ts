import { headers } from "next/headers";

import { isStaticPrototype } from "@/shared/config/env";

/**
 * Страница открыта с нуля, а не переходом внутри приложения.
 * При переходе (запрос с заголовком RSC) данные с сервера не считаем:
 * экран сразу показывает запомненное и обновляет его сам, переход не ждёт сервер.
 */
export async function firstLoad(): Promise<boolean> {
  if (isStaticPrototype) return false;
  return !(await headers()).has("rsc");
}
