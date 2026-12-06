// Команда (админ и контент-менеджер): роли и пароли для входа в админку. Только серверный код.
// В админку входят по почте и паролю. Пароль задаёт администратор, сотрудник может его поменять.
// Обычные люди входят по коду из письма или через Telegram, пароль у них не работает.
import { randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";
import { and, asc, eq, inArray } from "drizzle-orm";

import { assertAdmin } from "@/shared/auth/assert-admin";
import { contactOf, normalizeContact } from "@/shared/auth/contact";
import { isStaff, type PersonRole } from "@/shared/auth/roles";
import { parseStaffRoles } from "@/shared/auth/staff-roles";
import { account, db, removedMatetisContact, user } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";

/** Пароль сотрудника хранится как у Better Auth: учётная запись «credential». */
const PASSWORD_PROVIDER = "credential";
export const PASSWORD_MIN_LENGTH = 8;

export type StaffMember = { id: string; name: string; email: string; role: PersonRole; hasPassword: boolean };

function normalizedEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Человек по контакту карточки: почта, @ник или номер в Telegram. */
async function findByContact(raw: unknown) {
  const contact = normalizeContact(raw);
  const where = contact.startsWith("tg:")
    ? eq(user.telegramId, contact.slice(3))
    : contact.startsWith("@")
      ? eq(user.telegramUsername, contact.slice(1))
      : eq(user.email, contact);
  const [person] = await db
    .select({ id: user.id, email: user.email, telegramId: user.telegramId, role: user.role })
    .from(user)
    .where(where)
    .limit(1);
  return { contact, person: person ?? null };
}

/** Почта, которой человек войдёт в админку. У входа через Telegram её надо указать. */
function loginEmailFor(contact: string, existing: string | null, raw: unknown): string {
  if (existing) return existing;
  if (!contact.startsWith("@") && !contact.startsWith("tg:")) return contact;
  const email = normalizedEmail(raw);
  if (!email || email.startsWith("@") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("email_required", "Укажите почту для входа в админку");
  }
  return email;
}

function checkPassword(value: unknown): string {
  if (typeof value !== "string" || value.length < PASSWORD_MIN_LENGTH) {
    throw new AppError("short_password", `Пароль – не короче ${PASSWORD_MIN_LENGTH} знаков`);
  }
  return value;
}

/** Сохранить пароль человека: новый или вместо старого. */
export async function storePassword(userId: string, password: string) {
  const hash = await hashPassword(password);
  const updated = await db
    .update(account)
    .set({ password: hash, updatedAt: new Date() })
    .where(and(eq(account.userId, userId), eq(account.providerId, PASSWORD_PROVIDER)))
    .returning({ id: account.id });
  if (updated.length === 0) {
    await db.insert(account).values({
      id: randomUUID(),
      userId,
      accountId: userId,
      providerId: PASSWORD_PROVIDER,
      password: hash,
    });
  }
}

/** Все сотрудники: администраторы и контент-менеджеры. Только для администратора. */
export async function listStaffForAdmin(adminId: string): Promise<StaffMember[]> {
  await assertAdmin(adminId);
  const people = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      telegramId: user.telegramId,
      telegramUsername: user.telegramUsername,
      role: user.role,
    })
    .from(user)
    .where(inArray(user.role, ["admin", "content_manager"]))
    .orderBy(asc(user.role), asc(user.email));
  const withPassword = new Set(
    (
      await db
        .select({ userId: account.userId })
        .from(account)
        .where(and(eq(account.providerId, PASSWORD_PROVIDER), inArray(account.userId, people.map((person) => person.id))))
    ).map((row) => row.userId),
  );
  const registered = people.map((person) => ({
    id: person.id,
    name: person.name,
    // В списке команды контакт – почта или @ник. По нему открывается карточка.
    email: contactOf(person) ?? "",
    role: person.role as PersonRole,
    hasPassword: withPassword.has(person.id),
  }));
  const present = new Set(registered.map((person) => person.email));
  // Назначенные заранее видны сразу, даже если ещё ни разу не входили.
  const removed = new Set((await db.select().from(removedMatetisContact)).map(({ contact }) => contact));
  const assigned = [...parseStaffRoles(process.env.STAFF_ROLES).entries()]
    .filter(([contact]) => !contact.startsWith("@") && !contact.startsWith("tg:") && !present.has(contact))
    .map(([contact, role]) => ({ id: contact, name: "", email: contact, role, hasPassword: false }));
  return [...registered, ...assigned].filter(({ email }) => !removed.has(email));
}

/**
 * Назначить человеку роль: администратор, контент-менеджер или ученик.
 * Ищем по контакту карточки: почта, @ник или номер в Telegram.
 * Новому сотруднику нужен пароль. Если почты нет, её задают здесь: по ней входят в админку.
 * Вернуть в ученики – пароль удаляется, в админку он больше не войдёт.
 */
export async function setStaffRole(
  adminId: string,
  input: { email?: unknown; role?: unknown; password?: unknown; loginEmail?: unknown },
) {
  await assertAdmin(adminId);
  const role = input.role;
  if (role !== "admin" && role !== "content_manager" && role !== "user") {
    throw new AppError("invalid_role", "Выберите роль");
  }
  const original = await findByContact(input.email);
  const telegramContact = original.contact.startsWith("@") || original.contact.startsWith("tg:");
  const target = role !== "user" && telegramContact
    ? await findByContact(loginEmailFor(original.contact, null, input.loginEmail))
    : original;
  const { contact, person } = target;
  if (role === "user") {
    if (!person) throw new AppError("not_found", "Человек ещё не зарегистрирован");
    if (person.id === adminId) throw new AppError("own_role", "Свою роль администратора снять нельзя");
    await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, person.id));
    await db.delete(account).where(and(eq(account.userId, person.id), eq(account.providerId, PASSWORD_PROVIDER)));
    return { ok: true };
  }

  if (person?.telegramId) {
    throw new AppError("separate_staff_account", "Для админки укажите отдельную почту");
  }
  const loginEmail = loginEmailFor(contact, person?.email ?? null, input.loginEmail);
  const [emailOwner] = await db.select({ id: user.id }).from(user).where(eq(user.email, loginEmail)).limit(1);
  if (emailOwner && emailOwner.id !== person?.id) throw new AppError("email_taken", "Эта почта уже занята");
  if (!person && input.password === undefined) {
    throw new AppError("password_required", "Задайте пароль для входа в админку");
  }
  if (input.password !== undefined) checkPassword(input.password);

  let userId = person?.id ?? null;
  if (!userId) {
    userId = randomUUID();
    await db.insert(user).values({
      id: userId,
      name: "",
      email: loginEmail,
      role,
      consentedAt: new Date(),
    });
  } else if (person?.id === adminId && role !== "admin") {
    throw new AppError("own_role", "Свою роль администратора снять нельзя");
  }

  const [hasPassword] = await db
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, PASSWORD_PROVIDER)));
  if (!hasPassword && input.password === undefined) {
    throw new AppError("password_required", "Задайте пароль для входа в админку");
  }
  if (input.password !== undefined) await storePassword(userId, checkPassword(input.password));
  await db
    .update(user)
    .set({ role, email: loginEmail, updatedAt: new Date() })
    .where(eq(user.id, userId));
  return { ok: true };
}

/** Новый пароль сотруднику, например если он забыл свой. */
export async function resetStaffPassword(adminId: string, input: { email?: unknown; password?: unknown }) {
  await assertAdmin(adminId);
  const { person } = await findByContact(input.email);
  if (!person || !isStaff(person.role)) throw new AppError("not_found", "Такого сотрудника нет");
  await storePassword(person.id, checkPassword(input.password));
  return { ok: true };
}

/** Можно ли войти по паролю с этой почтой: только сотрудникам. */
export async function canSignInWithPassword(email: unknown): Promise<boolean> {
  const [person] = await db.select({ role: user.role }).from(user).where(eq(user.email, normalizedEmail(email)));
  return isStaff(person?.role);
}
