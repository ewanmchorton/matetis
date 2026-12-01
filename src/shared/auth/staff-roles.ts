// Команда, назначенная заранее: ник в Telegram или почта и роль в переменной STAFF_ROLES
// (через запятую: "@editor:content_manager, owner@example.ru:admin").
// При каждом входе человек получает эту роль, даже если аккаунта ещё не было.
// В коде контактов нет: репозиторий открыт всем.
import { contactOf, normalizeContact, type ContactPerson } from "./contact";

export type StaffRole = "admin" | "content_manager";

/** Контакты и роли из строки вида "@nick:content_manager, a@b.ru:admin". Неверные записи пропускаются. */
export function parseStaffRoles(raw: string | undefined): Map<string, StaffRole> {
  const roles = new Map<string, StaffRole>();
  for (const item of (raw ?? "").split(",")) {
    const separator = item.lastIndexOf(":");
    if (separator <= 0) continue;
    const role = item.slice(separator + 1).trim();
    if (role !== "admin" && role !== "content_manager") continue;
    try {
      roles.set(normalizeContact(item.slice(0, separator)), role);
    } catch {
      // Опечатка в переменной не должна ломать вход остальных.
    }
  }
  return roles;
}

/** Роль, назначенная человеку заранее. null – в списке команды его нет. */
export function staffRole(
  person: ContactPerson,
  roles = parseStaffRoles(process.env.STAFF_ROLES),
): StaffRole | null {
  const email = person.email ? contactOf({ email: person.email }) : null;
  const username = person.telegramUsername ? contactOf({ telegramUsername: person.telegramUsername }) : null;
  if (email && roles.has(email)) return roles.get(email) ?? null;
  if (username && roles.has(username)) return roles.get(username) ?? null;
  return null;
}
