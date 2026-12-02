import { redirect } from "next/navigation";

import { isAdminHost } from "@/shared/config/admin-host";
import { routes } from "@/shared/config/routes";
import { getCurrentUser, isStaticPrototype } from "@/shared/auth/session";
import { AdminElementsPage } from "@/views/admin-elements";
import { AdminMatetisPage } from "@/views/admin-matetis";

/** Администратор попадает в «Матэтисы». Контент-менеджер этот раздел не видит и открывает стихии. */
export default async function AdminHomePage() {
  if (isStaticPrototype) redirect(routes.adminMatetis);
  const user = await getCurrentUser();
  // На admin.домен корень и есть админка: адрес остаётся https://admin.домен/
  if (await isAdminHost()) {
    if (user?.role === "admin") return <AdminMatetisPage />;
    return <AdminElementsPage />;
  }
  redirect(user?.role === "admin" ? routes.adminMatetis : routes.adminElements);
}
