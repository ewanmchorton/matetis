import { request } from "@/shared/api/request";
import { routes } from "@/shared/config/routes";

/** Куда вести вошедшего человека: знакомство с приложением, тест или программа. */
export async function routeAfterSignIn(name: string): Promise<string> {
  // Имя спрашивает тест, поэтому пустое имя – первый вход: сначала знакомство с приложением.
  if (!name) return routes.onboarding;
  // Не удалось узнать, пройден ли тест, – открываем программу.
  const current = await request<{ type: unknown }>("/api/type-test").catch(() => null);
  return current && !current.type ? routes.typeTest : routes.program;
}
