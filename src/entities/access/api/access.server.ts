// Доступ по подписке: статус человека, продление, закрытие и настройки. Только серверный код.
// Периоды и настройки видит и меняет только администратор. Сам человек видит свой статус.
// Проверку входа делает вызывающий код.
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";

import { getPersonTypeByCode } from "@/entities/person-type";
import { assertAdmin } from "@/shared/auth/assert-admin";
import { contactOf, normalizeContact, normalizeTelegramUsername, type ContactPerson } from "@/shared/auth/contact";
import { isStaff } from "@/shared/auth/roles";
import { staffRole } from "@/shared/auth/staff-roles";
import { accessExpiryReminder, accessPeriod, accessSettings, db, personReach, removedMatetisContact, typeTestAttempt, user, verification } from "@/shared/db";
import { personByContact } from "@/shared/db/person-by-contact";
import { AppError } from "@/shared/lib/app-error";

import { accessStatsMonths, minskMonthKey } from "../model/months";
import { notifyAccessOpened } from "./access-opened.server";
import { rememberTelegramReach } from "./telegram-reach";

/** За сколько дней до окончания доступ считается «скоро закончится». */
export const EXPIRING_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type AccessStatus =
  /** Администратор или контент-менеджер: доступ есть всегда. */
  | { kind: "staff" }
  /** Доступ идёт до until. expiring – осталось EXPIRING_DAYS дней или меньше. */
  | { kind: "active"; until: Date; daysLeft: number; expiring: boolean }
  | { kind: "scheduled"; startsAt: Date }
  | { kind: "expired"; endedAt: Date }
  /** Зарегистрирован и прошёл тест, а доступ ещё не открывали. */
  | { kind: "request" }
  /** Доступ не открывали, теста нет. */
  | { kind: "none" };

type PeriodDates = { startsAt: Date; endsAt: Date };

export type AccessPeriod = PeriodDates & {
  /** null – для этого срока цены нет, сумму в карточке не спрашиваем. */
  amountCents: number | null;
  currency: string;
  method: "manual";
  createdAt: Date;
};

export type AccessSettings = {
  adminPhone: string;
  /** Ник в Telegram без @. Пустой – Telegram открывается по телефону. */
  adminTelegram: string;
  firstMonthCents: number;
  monthCents: number;
  threeMonthsCents: number;
};

/** Сроки продления с кнопок карточки. «До даты» передаётся отдельно. */
export const ACCESS_TERMS = [1, 3, 12] as const;
export type AccessTerm = (typeof ACCESS_TERMS)[number];

/** Подставленная сумма для каждого срока. null – цены нет, период сохранится без суммы. */
export type SuggestedAmounts = Record<AccessTerm, number | null>;

/** Статус по периодам одного человека. Без теста и роли: их учитывает вызывающий код. */
export function statusFromPeriods(periods: PeriodDates[], now: Date): AccessStatus {
  const current = periods.find((period) => period.startsAt <= now && now < period.endsAt);
  if (current) {
    // Продления идут встык, поэтому доступ длится до конца последнего примыкающего периода.
    let until = current.endsAt;
    for (let extended = true; extended; ) {
      extended = false;
      for (const period of periods) {
        if (period.startsAt <= until && period.endsAt > until) {
          until = period.endsAt;
          extended = true;
        }
      }
    }
    const left = until.getTime() - now.getTime();
    return { kind: "active", until, daysLeft: Math.ceil(left / DAY_MS), expiring: left <= EXPIRING_DAYS * DAY_MS };
  }
  const future = periods.filter((period) => period.startsAt > now && period.endsAt > period.startsAt);
  if (future.length > 0) {
    return { kind: "scheduled", startsAt: new Date(Math.min(...future.map((period) => period.startsAt.getTime()))) };
  }
  const ended = periods.filter((period) => period.endsAt <= now);
  if (ended.length === 0) return { kind: "none" };
  return { kind: "expired", endedAt: new Date(Math.max(...ended.map((period) => period.endsAt.getTime()))) };
}

/** Та же дата через months месяцев. 31 января + 1 месяц = 28 (29) февраля. */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

function suggestAmounts(settings: AccessSettings, isFirst: boolean): SuggestedAmounts {
  // Первый период – цена первого месяца. На 3 и 12 месяцев сразу цены нет.
  if (isFirst) return { 1: settings.firstMonthCents, 3: null, 12: null };
  return { 1: settings.monthCents, 3: settings.threeMonthsCents, 12: null };
}

async function periodsOf(contact: string | null): Promise<AccessPeriod[]> {
  if (!contact) return [];
  return db
    .select({
      startsAt: accessPeriod.startsAt,
      endsAt: accessPeriod.endsAt,
      amountCents: accessPeriod.amountCents,
      currency: accessPeriod.currency,
      method: accessPeriod.method,
      createdAt: accessPeriod.createdAt,
    })
    .from(accessPeriod)
    .where(eq(accessPeriod.contact, contact))
    .orderBy(desc(accessPeriod.startsAt), desc(accessPeriod.createdAt));
}

async function hasTakenTest(personId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: typeTestAttempt.id })
    .from(typeTestAttempt)
    .where(eq(typeTestAttempt.userId, personId))
    .limit(1);
  return Boolean(row);
}

async function readSettings(): Promise<AccessSettings> {
  const [row] = await db
    .select({
      adminPhone: accessSettings.adminPhone,
      adminTelegram: accessSettings.adminTelegram,
      firstMonthCents: accessSettings.firstMonthCents,
      monthCents: accessSettings.monthCents,
      threeMonthsCents: accessSettings.threeMonthsCents,
    })
    .from(accessSettings)
    .limit(1);
  if (!row) throw new Error("Нет записи access_settings: примените миграции");
  return row;
}

type Viewer = ContactPerson & { id: string; role?: string | null };

export async function accessStatusOf(viewer: Viewer, now: Date): Promise<AccessStatus> {
  if (isStaff(viewer.role)) return { kind: "staff" };
  const status = statusFromPeriods(await periodsOf(contactOf(viewer)), now);
  if (status.kind === "none" && (await hasTakenTest(viewer.id))) return { kind: "request" };
  return status;
}

/** Есть ли у человека доступ к платной части приложения. */
export async function hasAccess(viewer: Viewer, now = new Date()): Promise<boolean> {
  const status = await accessStatusOf(viewer, now);
  return status.kind === "staff" || status.kind === "active";
}

/** Свой статус, свой контакт (почта или ник в Telegram) и контакт администратора – для экранов без доступа и готового сообщения. */
export async function getMyAccess(viewer: Viewer, now = new Date()) {
  const [status, settings] = await Promise.all([accessStatusOf(viewer, now), readSettings()]);
  return {
    owner: viewer.id,
    status,
    contact: contactOf(viewer),
    adminPhone: settings.adminPhone,
    adminTelegram: settings.adminTelegram,
  };
}

export type AccessListItem = {
  /** Почта, @ник или tg:номер в Telegram. */
  contact: string;
  /** null – контакт добавили заранее, человек ещё не зарегистрировался. */
  name: string | null;
  status: AccessStatus;
  typeId?: string;
};

// Сначала то, что ждёт действия: заявки, скоро закончится, закончился; потом остальные.
function attentionOrder(status: AccessStatus): number {
  if (status.kind === "request") return 0;
  if (status.kind === "active") return status.expiring ? 1 : 3;
  if (status.kind === "expired") return 2;
  return 4;
}

function statusTime(status: AccessStatus): number {
  if (status.kind === "active") return status.until.getTime();
  if (status.kind === "expired") return -status.endedAt.getTime();
  return 0;
}

/**
 * Все матэтисы для раздела «Матэтисы»: зарегистрированные (кроме команды) и контакты, добавленные заранее.
 * search – часть почты, ника или имени.
 */
export async function listAccessForAdmin(adminId: string, search = "", now = new Date()): Promise<AccessListItem[]> {
  await assertAdmin(adminId);
  const [items, removed] = await Promise.all([listAccessItems(search, now), db.select().from(removedMatetisContact)]);
  const removedContacts = new Set(removed.map(({ contact }) => contact));
  return items.filter(({ contact }) => !removedContacts.has(contact));
}

/** То же без проверки роли – для серверных задач (ежедневная сводка). */
export async function listAccessItems(search = "", now = new Date()): Promise<AccessListItem[]> {
  const [people, testTakers, periods] = await Promise.all([
    db
      .select({ id: user.id, name: user.name, email: user.email, telegramId: user.telegramId, telegramUsername: user.telegramUsername })
      .from(user)
      .where(eq(user.role, "user")),
    db
      .selectDistinctOn([typeTestAttempt.userId], {
        userId: typeTestAttempt.userId,
        code: typeTestAttempt.group1Code,
        code2: typeTestAttempt.group2Code,
      })
      .from(typeTestAttempt)
      .orderBy(asc(typeTestAttempt.userId), desc(typeTestAttempt.takenAt), desc(typeTestAttempt.id)),
    db.select({ contact: accessPeriod.contact, startsAt: accessPeriod.startsAt, endsAt: accessPeriod.endsAt }).from(accessPeriod),
  ]);

  const latestTestByPerson = new Map(testTakers.map((row) => [row.userId, row]));
  const periodsByContact = new Map<string, PeriodDates[]>();
  for (const period of periods) {
    periodsByContact.set(period.contact, [...(periodsByContact.get(period.contact) ?? []), period]);
  }

  const items = new Map<string, AccessListItem>();
  for (const person of people) {
    const contact = contactOf(person);
    if (!contact) continue;
    let status = statusFromPeriods(periodsByContact.get(contact) ?? [], now);
    const test = latestTestByPerson.get(person.id);
    if (status.kind === "none" && test) status = { kind: "request" };
    const typeId = test && getPersonTypeByCode(test.code + test.code2)?.id;
    items.set(contact, { contact, name: person.name, status, typeId });
  }
  for (const [contact, contactPeriods] of periodsByContact) {
    if (!items.has(contact)) items.set(contact, { contact, name: null, status: statusFromPeriods(contactPeriods, now) });
  }

  const query = search.trim().toLowerCase();
  return [...items.values()]
    .filter((item) => !query || item.contact.includes(query) || item.name?.toLowerCase().includes(query))
    .sort(
      (a, b) =>
        attentionOrder(a.status) - attentionOrder(b.status) ||
        statusTime(a.status) - statusTime(b.status) ||
        a.contact.localeCompare(b.contact),
    );
}

export type PreferredChannel = "telegram" | "viber";

/** Как писать человеку. Пустые поля – администратор ещё не записал. */
export type PersonReach = {
  /** Ник без @. */
  telegram: string | null;
  phone: string | null;
  preferred: PreferredChannel;
};

const emptyReach = (): PersonReach => ({ telegram: null, phone: null, preferred: "telegram" });

export type AccessCard = AccessListItem & {
  /** Зарегистрированный человек с этим контактом: id и роль. null – ещё не зарегистрировался. */
  userId: string | null;
  role: string | null;
  /** Почта для входа в админку. У вошедшего только через Telegram её нет. */
  loginEmail: string | null;
  /** Новые сверху. */
  periods: AccessPeriod[];
  suggestedAmounts: SuggestedAmounts;
  reach: PersonReach;
};

async function reachOf(contact: string): Promise<PersonReach> {
  const [row] = await db
    .select({
      telegram: personReach.telegramUsername,
      phone: personReach.phone,
      preferred: personReach.preferred,
    })
    .from(personReach)
    .where(eq(personReach.contact, contact))
    .limit(1);
  if (!row || (row.preferred !== "telegram" && row.preferred !== "viber")) return emptyReach();
  return { telegram: row.telegram, phone: row.phone, preferred: row.preferred };
}

/** Роль, назначенная контакту заранее. null – в списке команды его нет. */
function roleAssignedTo(contact: string) {
  if (contact.startsWith("@") || contact.startsWith("tg:")) return null;
  return staffRole({ email: contact });
}

async function cardOf(contact: string, now: Date): Promise<AccessCard> {
  const [periods, [person], settings, reach] = await Promise.all([
    periodsOf(contact),
    db
      .select({ id: user.id, name: user.name, role: user.role, email: user.email })
      .from(user)
      .where(personByContact(contact))
      .limit(1),
    readSettings(),
    reachOf(contact),
  ]);
  // Роль из списка команды видна сразу, ещё до первого входа. Уже выданная роль сотрудника важнее.
  // Статус доступа при этом тот же, что у матэтиса: карточка не меняет вид из-за роли.
  const role = isStaff(person?.role) ? person.role : (roleAssignedTo(contact) ?? person?.role ?? null);
  let status = statusFromPeriods(periods, now);
  if (person && status.kind === "none" && (await hasTakenTest(person.id))) status = { kind: "request" };
  return {
    contact,
    name: person?.name ?? null,
    userId: person?.id ?? null,
    role,
    loginEmail: person?.email ?? null,
    status,
    periods,
    suggestedAmounts: suggestAmounts(settings, periods.length === 0),
    reach: await withLoginTelegram(contact, reach),
  };
}

/** Ник из входа через Telegram виден в контактах, даже если админ его ещё не сохранял. */
async function withLoginTelegram(contact: string, reach: PersonReach): Promise<PersonReach> {
  if (reach.telegram || !contact.startsWith("@")) return reach;
  const telegram = contact.slice(1);
  await rememberTelegramReach(contact, telegram);
  return { ...reach, telegram };
}

/** Карточка человека: статус, история оплат и суммы для кнопок продления. */
export async function getAccessCardForAdmin(adminId: string, rawContact: unknown, now = new Date()) {
  await assertAdmin(adminId);
  return cardOf(normalizeContact(rawContact), now);
}

/** Убрать карточку контакта без истории доступа из списка админки. */
export async function removeMatetisContact(adminId: string, rawContact: unknown) {
  await assertAdmin(adminId);
  const contact = normalizeContact(rawContact);
  await db.transaction(async (tx) => {
    const [period] = await tx
      .select({ id: accessPeriod.id })
      .from(accessPeriod)
      .where(eq(accessPeriod.contact, contact))
      .limit(1);
    if (period) {
      throw new AppError("contact_in_use", "У контакта есть история доступа");
    }
    await tx.insert(removedMatetisContact).values({ contact }).onConflictDoNothing();
  });
  return { ok: true };
}

/** Удаление привязано к ID открытой карточки: тот же контакт после повторной регистрации получит новый ID. */
export async function deleteMatetisProfile(adminId: string, rawContact: unknown, userId: unknown) {
  await assertAdmin(adminId);
  const contact = normalizeContact(rawContact);
  if (typeof userId !== "string" || !userId) throw new AppError("missing_profile", "Выберите профиль");
  await db.transaction(async (tx) => {
    const [person] = await tx.select().from(user).where(eq(user.id, userId)).for("update");
    if (!person || contactOf(person) !== contact) {
      throw new AppError("profile_changed", "Карточка изменилась. Откройте её заново.");
    }
    const contacts = person.telegramId ? [contact, `tg:${person.telegramId}`] : [contact];
    await tx.delete(accessExpiryReminder).where(inArray(accessExpiryReminder.contact, contacts));
    await tx.delete(personReach).where(inArray(personReach.contact, contacts));
    await tx.delete(accessPeriod).where(inArray(accessPeriod.contact, contacts));
    await tx.delete(removedMatetisContact).where(inArray(removedMatetisContact.contact, contacts));
    if (staffRole(person)) await tx.insert(removedMatetisContact).values({ contact });
    if (person.email) {
      await tx.delete(verification).where(eq(verification.identifier, `sign-in-otp-${person.email}`));
    }
    // Связанные по user_id записи, включая сессии, тест и журнал, удаляет PostgreSQL.
    await tx.delete(user).where(eq(user.id, person.id));
  });
  return { ok: true };
}

function parsePhone(raw: unknown): string | null {
  const value = typeof raw === "string" ? raw.replace(/[\s()-]/g, "") : "";
  if (!value) return null;
  if (!/^\+\d{7,15}$/.test(value)) throw new AppError("invalid_phone", "Телефон – в формате +375291234567");
  return value;
}

function parseTelegram(raw: unknown): string | null {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;
  const username = normalizeTelegramUsername(value);
  if (!username) throw new AppError("invalid_telegram", "Ник в Telegram – латинские буквы, цифры и _, от 5 символов");
  return username;
}

/** Записать, как писать человеку: ник, телефон и удобный способ. Возвращает обновлённую карточку. */
export async function savePersonReach(
  adminId: string,
  rawContact: unknown,
  input: { telegram?: unknown; phone?: unknown; preferred?: unknown },
  now = new Date(),
) {
  await assertAdmin(adminId);
  const contact = normalizeContact(rawContact);
  const preferred = input.preferred === "viber" || input.preferred === "telegram" ? input.preferred : null;
  if (!preferred) throw new AppError("invalid_channel", "Выберите Telegram или Viber");
  const telegram = parseTelegram(input.telegram);
  const phone = parsePhone(input.phone);
  await db
    .insert(personReach)
    .values({ contact, telegramUsername: telegram, phone, preferred })
    .onConflictDoUpdate({
      target: personReach.contact,
      set: { telegramUsername: telegram, phone, preferred, updatedAt: now },
    });
  return cardOf(contact, now);
}

export type ExtendAccessInput = {
  /** Дата первого дня доступа по Минску, YYYY-MM-DD. */
  startsOn?: unknown;
  /** 1, 3 или 12 месяцев. */
  months?: unknown;
  /** «До даты»: дата окончания вместо срока. */
  until?: unknown;
  /** Сумма в евроцентах. Не передана – берётся из цен, а если цены нет, период сохраняется без суммы. */
  amountCents?: unknown;
};

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Открыть или продлить доступ. Идущий доступ продлевается с даты окончания,
 * закончившийся или новый – с текущего момента. Почту или ник можно добавить до регистрации.
 */
export async function extendAccess(adminId: string, rawContact: unknown, input: ExtendAccessInput, now = new Date()) {
  await assertAdmin(adminId);
  const contact = normalizeContact(rawContact);
  const card = await cardOf(contact, now);
  if (card.status.kind === "scheduled") {
    throw new AppError("access_scheduled", "Доступ уже запланирован. Сначала отмените его, чтобы выбрать другой срок.");
  }
  const minskOffset = 3 * 60 * 60 * 1_000;
  let startsAt = card.status.kind === "active" ? card.status.until : now;
  const scheduled = input.startsOn !== undefined;
  if (scheduled) {
    if (isStaff(card.role)) throw new AppError("staff_access", "Дата открытия доступна только для матэтисов");
    const day = input.startsOn;
    const start = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)
      ? parseDate(`${day}T00:00:00Z`)
      : null;
    if (!start || start.toISOString().slice(0, 10) !== day) {
      throw new AppError("invalid_start", "Укажите дату открытия");
    }
    startsAt = new Date(start.getTime() - minskOffset);
    if (startsAt <= now) throw new AppError("invalid_start", "Выберите будущую дату открытия");
    if (card.status.kind === "active" && startsAt < card.status.until) {
      throw new AppError("invalid_start", "Выберите дату после окончания текущего доступа");
    }
  }

  let endsAt: Date;
  let term: AccessTerm | null = null;
  if (input.until !== undefined && input.until !== null) {
    const until = parseDate(input.until);
    if (!until) throw new AppError("invalid_until", "Укажите дату окончания");
    if (until <= startsAt) {
      throw new AppError("invalid_until", `Дата окончания должна быть позже ${startsAt.toLocaleDateString("ru-RU")}`);
    }
    endsAt = until;
  } else {
    term = ACCESS_TERMS.find((months) => months === input.months) ?? null;
    if (!term) throw new AppError("invalid_term", "Выберите срок: 1, 3 или 12 месяцев");
    endsAt = scheduled
      ? new Date(addMonths(new Date(startsAt.getTime() + minskOffset), term).getTime() - minskOffset)
      : addMonths(startsAt, term);
  }

  if (card.periods.some((period) => period.startsAt < endsAt && period.endsAt > startsAt && period.endsAt > period.startsAt)) {
    throw new AppError("access_overlap", "Выбранный срок пересекается с уже записанным периодом доступа");
  }

  let amountCents: number | null = term ? card.suggestedAmounts[term] : null;
  if (input.amountCents !== undefined && input.amountCents !== null) {
    if (typeof input.amountCents !== "number" || !Number.isInteger(input.amountCents) || input.amountCents < 0) {
      throw new AppError("invalid_amount", "Сумма – целое число не меньше нуля");
    }
    amountCents = input.amountCents;
  }

  await db.insert(accessPeriod).values({
    contact, startsAt, endsAt, amountCents, createdBy: adminId, createdAt: now,
    notifyAfter: scheduled ? startsAt : null,
  });
  // «Одобрить» и повторное открытие после окончания. Продление идущего доступа – без сообщения.
  if (!scheduled && card.status.kind !== "active" && card.status.kind !== "staff") await notifyAccessOpened(contact);
  return cardOf(contact, now);
}

/** Закрыть доступ сейчас. Периоды не удаляются: история оплат остаётся. */
export async function closeAccess(adminId: string, rawContact: unknown, now = new Date()) {
  await assertAdmin(adminId);
  const contact = normalizeContact(rawContact);
  // Будущие периоды (продление поверх идущего) тоже прекращаются: становятся нулевой длины.
  await db
    .update(accessPeriod)
    .set({ endsAt: sql`greatest(${accessPeriod.startsAt}, ${now})` })
    .where(and(eq(accessPeriod.contact, contact), gt(accessPeriod.endsAt, now)));
  return cardOf(contact, now);
}

export type AccessMonthStat = {
  /** Год и месяц по Минску, например 2026-11. */
  month: string;
  /** Люди, которым в этом месяце открыли доступ впервые. */
  newcomers: number;
  /** Люди, которым в этом месяце продлили уже открытый доступ. */
  renewals: number;
};

/** Сколько новых и продливших за период графика. Считается из периодов доступа, отдельно не хранится. */
export async function accessMonthlyStats(adminId: string): Promise<AccessMonthStat[]> {
  await assertAdmin(adminId);
  const [rows, admins] = await Promise.all([
    db.select({ contact: accessPeriod.contact, createdAt: accessPeriod.createdAt }).from(accessPeriod),
    db
      .select({ email: user.email, telegramUsername: user.telegramUsername, telegramId: user.telegramId })
      .from(user)
      .where(eq(user.role, "admin")),
  ]);
  const adminContacts = new Set(admins.flatMap(({ email, telegramUsername, telegramId }) => [
    contactOf({ email }),
    contactOf({ telegramUsername }),
    contactOf({ telegramId }),
  ]));
  const byContact = new Map<string, Date[]>();
  for (const row of rows) {
    if (adminContacts.has(row.contact)) continue;
    const dates = byContact.get(row.contact) ?? [];
    dates.push(row.createdAt);
    byContact.set(row.contact, dates);
  }
  const newcomers = new Map<string, Set<string>>();
  const renewals = new Map<string, Set<string>>();
  for (const [contact, dates] of byContact) {
    dates.sort((left, right) => left.getTime() - right.getTime());
    dates.forEach((date, index) => {
      const month = minskMonthKey(date);
      const bucket = index === 0 ? newcomers : renewals;
      const people = bucket.get(month) ?? new Set<string>();
      people.add(contact);
      bucket.set(month, people);
    });
  }
  return accessStatsMonths().map((month) => ({
    month,
    newcomers: newcomers.get(month)?.size ?? 0,
    renewals: renewals.get(month)?.size ?? 0,
  }));
}

export async function getAccessSettingsForAdmin(adminId: string): Promise<AccessSettings> {
  await assertAdmin(adminId);
  return readSettings();
}

function priceOf(value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new AppError("invalid_price", "Цена – целое число не меньше нуля");
  }
  return value;
}

/** Изменить контакт администратора и цены. Не переданные поля остаются прежними. */
export async function updateAccessSettings(adminId: string, changes: Partial<Record<keyof AccessSettings, unknown>>) {
  await assertAdmin(adminId);
  const current = await readSettings();
  let adminPhone = current.adminPhone;
  if (changes.adminPhone !== undefined) {
    adminPhone = typeof changes.adminPhone === "string" ? changes.adminPhone.replace(/[^\d+]/g, "") : "";
    if (!/^\+\d{7,15}$/.test(adminPhone)) throw new AppError("invalid_phone", "Телефон – в формате +375291234567");
  }
  let adminTelegram = current.adminTelegram;
  if (changes.adminTelegram !== undefined) {
    adminTelegram = typeof changes.adminTelegram === "string" ? changes.adminTelegram.trim().replace(/^@/, "") : "";
    if (adminTelegram && !/^[A-Za-z0-9_]{5,32}$/.test(adminTelegram)) {
      throw new AppError("invalid_telegram", "Ник в Telegram – латинские буквы, цифры и _, от 5 символов");
    }
  }
  const next: AccessSettings = {
    adminPhone,
    adminTelegram,
    firstMonthCents: priceOf(changes.firstMonthCents, current.firstMonthCents),
    monthCents: priceOf(changes.monthCents, current.monthCents),
    threeMonthsCents: priceOf(changes.threeMonthsCents, current.threeMonthsCents),
  };
  await db.update(accessSettings).set(next).where(eq(accessSettings.id, true));
  return next;
}
