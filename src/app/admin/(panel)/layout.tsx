import { appPath } from "@/shared/config/app-path";
import { routes } from "@/shared/config/routes";
import type { PersonRole } from "@/shared/auth/roles";
import { getCurrentUser, isStaticPrototype, requireAdminPage } from "@/shared/auth/session";
import { isAdminHost } from "@/shared/config/admin-host";
import { AdminShell } from "@/widgets/admin-shell";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdminPage();
  // В прототипе для Pages входа нет: показываем админку как администратору.
  const role: PersonRole = isStaticPrototype ? "admin" : ((await getCurrentUser())?.role as PersonRole);
  const onAdminHost = await isAdminHost();
  const publicAppUrl = onAdminHost && process.env.BETTER_AUTH_URL
    ? new URL(appPath(routes.program), process.env.BETTER_AUTH_URL).href
    : undefined;
  return (
    <AdminShell role={role} onAdminHost={onAdminHost} publicAppUrl={publicAppUrl}>
      {children}
    </AdminShell>
  );
}
