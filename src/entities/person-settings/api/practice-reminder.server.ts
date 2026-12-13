// Напоминания о практиках в главное приложение. Только серверный код.
// Обычно утро в 8:00 и вечер в 20:00 по часам телефона.
// Если этот час не входит в промежуток уведомлений из профиля, напоминание уходит на границу промежутка:
// утро – в час «с», вечер – в час «до».
import { and, desc, eq, lte, max, sql } from "drizzle-orm";

import { hasAccess } from "@/entities/access/server";
import { DEFAULT_TIME_ZONE, localDay, localHour } from "@/entities/daily-phrase/model/zoned-time";
import { isInTheApp, countsAsMorningActivity, reminderDueNow } from "@/entities/person-settings/model/reminder-time";
import type { ContactPerson } from "@/shared/auth/contact";
import { routes } from "@/shared/config/routes";
import { db, personSettings, practiceMark, practiceReminderDelivery, practiceReminderText, pushSubscription, user } from "@/shared/db";
import { sendPushToUser } from "@/shared/push/subscriptions.server";

import { reminderContent, type ReminderPart } from "../model/reminder-content";

const MORNING_HOUR = 8;
const EVENING_HOUR = 20;
/** Промежуток уведомлений, если человек его ещё не менял: с 9 до 21. */
const DEFAULT_FROM_HOUR = 9;
const DEFAULT_TO_HOUR = 21;

/**
 * В какой час отправить утро и вечер.
 * 8 и 20 остаются, если они внутри промежутка «с–до». Иначе утро – нижняя граница, вечер – верхняя.
 * «До 24:00» – это полночь, час 0.
 */
export function practiceReminderHours(fromHour: number, toHour: number): { morning: number; evening: number } {
  const inside = (hour: number) => hour >= fromHour && hour < toHour;
  return {
    morning: inside(MORNING_HOUR) ? MORNING_HOUR : fromHour,
    evening: inside(EVENING_HOUR) ? EVENING_HOUR : toHour === 24 ? 0 : toHour,
  };
}

/**
 * Отправить утренние и вечерние напоминания тем, кто включил их и разрешил уведомления
 * в главном приложении. Проверка идёт раз в несколько минут, но только в свой час:
 * прошедшее утро днём не досылается.
 * Утро не уходит, если человек с 03:00 этого дня уже сам открыл приложение или отметил практику.
 * Пока он в приложении, не уходит ни утро, ни вечер. Возвращает, сколько напоминаний ушло.
 */
export async function sendPracticeReminders(now = new Date()): Promise<number> {
  const people = await db
    .selectDistinct({
      id: user.id,
      email: user.email,
      telegramId: user.telegramId,
      telegramUsername: user.telegramUsername,
      role: user.role,
      morningReminder: personSettings.morningReminder,
      eveningReminder: personSettings.eveningReminder,
      fromHour: personSettings.phraseFromHour,
      toHour: personSettings.phraseToHour,
      timeZone: personSettings.timeZone,
      appOpenedAt: personSettings.appOpenedAt,
    })
    .from(user)
    .innerJoin(
      pushSubscription,
      and(eq(pushSubscription.userId, user.id), eq(pushSubscription.audience, "person")),
    )
    .leftJoin(personSettings, eq(personSettings.userId, user.id));

  let sentCount = 0;
  for (const person of people) {
    const timeZone = person.timeZone ?? DEFAULT_TIME_ZONE;
    const hour = localHour(now, timeZone);
    const slots = practiceReminderHours(person.fromHour ?? DEFAULT_FROM_HOUR, person.toHour ?? DEFAULT_TO_HOUR);
    const due: ReminderPart[] = [];
    const day = localDay(now, timeZone);
    // Нет строки настроек – утро включено, вечер выключен.
    if (reminderDueNow(hour, slots.morning) && person.morningReminder !== false) due.push("morning");
    if (reminderDueNow(hour, slots.evening) && person.eveningReminder === true) due.push("evening");
    for (const part of due) {
      try {
        if (isInTheApp(person.appOpenedAt, now)) continue;
        if (part === "morning" && countsAsMorningActivity(person.appOpenedAt, now, timeZone)) continue;
        if (part === "morning" && countsAsMorningActivity(await lastPracticeAt(person.id, day, now), now, timeZone)) continue;
        if (await sendReminder(person, part, day, now)) sentCount++;
      } catch (error) {
        console.error("Напоминание о практике не отправлено", error);
      }
    }
  }
  return sentCount;
}

type Recipient = ContactPerson & { id: string; role: string | null };

/** Последняя отметка практики на этот день к моменту проверки. */
async function lastPracticeAt(userId: string, day: string, now: Date): Promise<Date | null> {
  const [row] = await db
    .select({ createdAt: practiceMark.createdAt })
    .from(practiceMark)
    .where(and(eq(practiceMark.userId, userId), eq(practiceMark.day, day), lte(practiceMark.createdAt, now)))
    .orderBy(desc(practiceMark.createdAt))
    .limit(1);
  return row?.createdAt ?? null;
}

/** В каждом круге текст уходит человеку один раз. Новые варианты сразу участвуют в выборе. */
async function pickReminder(userId: string, part: ReminderPart) {
  const options = await db.select({ id: practiceReminderText.id, text: practiceReminderText.text })
    .from(practiceReminderText).where(eq(practiceReminderText.part, part));
  if (!options.length) return { id: null, text: reminderContent[part].fallback, round: 1 };

  const delivery = practiceReminderDelivery;
  const recipient = and(eq(delivery.userId, userId), eq(delivery.part, part));
  const latestRound = db.select({ value: max(delivery.round) }).from(delivery).where(recipient);
  const history = await db.select({ id: delivery.textId, round: delivery.round })
    .from(delivery).where(and(recipient, eq(delivery.round, latestRound))).orderBy(desc(delivery.sentAt));
  const used = new Set(history.map((row) => row.id));
  let round = history[0]?.round ?? 1;
  let candidates = options.filter((option) => !used.has(option.id));
  if (!candidates.length) {
    round++;
    candidates = options.length === 1 ? options : options.filter((option) => option.id !== history[0].id);
  }
  return { ...candidates[Math.floor(Math.random() * candidates.length)], round };
}

async function sendReminder(person: Recipient, part: ReminderPart, day: string, now: Date): Promise<boolean> {
  const [already] = await db
    .select({ userId: practiceReminderDelivery.userId })
    .from(practiceReminderDelivery)
    .where(
      and(
        eq(practiceReminderDelivery.userId, person.id),
        eq(practiceReminderDelivery.day, day),
        eq(practiceReminderDelivery.part, part),
      ),
    )
    .limit(1);
  if (already || !(await hasAccess(person, now))) return false;

  const choice = await pickReminder(person.id, part);
  const delivered = await sendPushToUser(
    person.id,
    { title: reminderContent[part].title, body: choice.text, url: routes.program, topic: part },
    "person",
  );
  if (delivered === 0) return false;
  // Даже если текст удалили во время отправки, отметка за день должна сохраниться.
  const textId = choice.id
    ? sql`(select ${practiceReminderText.id} from ${practiceReminderText} where ${practiceReminderText.id} = ${choice.id})`
    : null;
  await db
    .insert(practiceReminderDelivery)
    .values({ userId: person.id, day, part, sentAt: now, textId, round: choice.round })
    .onConflictDoNothing();
  return true;
}
