import { redirect } from "next/navigation";

import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { routes } from "@/shared/config/routes";

/** Администратор попадает в «Матэтисы». Контент-менеджер этот раздел не видит и открывает стихии. */
export default async function AdminHomePage() {
  if (isStaticPrototype) redirect(routes.adminMatetis);
  const user = await getCurrentUser();
  redirect(user?.role === "admin" ? routes.adminMatetis : routes.adminElements);
}
