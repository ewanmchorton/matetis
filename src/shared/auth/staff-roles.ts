import { staffEmail, type ContactPerson } from "./contact";

export type StaffRole = "admin" | "content_manager";

/** Контакты и роли из строки вида "editor@example.ru:content_manager, a@b.ru:admin". Неверные записи пропускаются. */
export function parseStaffRoles(raw: string | undefined): Map<string, StaffRole> {
  const roles = new Map<string, StaffRole>();
  for (const item of (raw ?? "").split(",")) {
    const separator = item.lastIndexOf(":");
    if (separator <= 0) continue;
    const role = item.slice(separator + 1).trim();
    if (role !== "admin" && role !== "content_manager") continue;
    const email = staffEmail({ email: item.slice(0, separator) });
    if (email) roles.set(email, role);
  }
  return roles;
}

/** Роль, назначенная человеку заранее. null – в списке команды его нет. */
export function staffRole(
  person: ContactPerson,
  roles = parseStaffRoles(process.env.STAFF_ROLES),
): StaffRole | null {
  const email = staffEmail(person);
  return email ? roles.get(email) ?? null : null;
}
