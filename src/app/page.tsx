import { redirect } from "next/navigation";

import { getMyCurrentType } from "@/entities/type-test-attempt/server";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { routes } from "@/shared/config/routes";

/**
 * Корень приложения: ссылки на matetis.ru/app и значки, поставленные до перехода на start_url /program.
 * Куда отправить, решает сервер: без загрузки кода и лишних запросов из телефона.
 * Свёрнутое приложение телефон возвращает на тот же экран сам, сюда оно не попадает.
 */
export default async function Home() {
  if (isStaticPrototype) redirect(routes.auth);
  const user = await getCurrentUser();
  if (!user) redirect(routes.auth);
  // Имя спрашивает тест, поэтому пустое имя – первый вход: сначала знакомство с приложением.
  if (!user.name) redirect(routes.onboarding);
  redirect((await getMyCurrentType(user.id)) ? routes.program : routes.typeTest);
}
