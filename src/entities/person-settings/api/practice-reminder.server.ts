// Напоминания о практиках в главное приложение. Только серверный код.
// Обычно утро в 8:00 и вечер в 20:00 по часам телефона.
// Если этот час не входит в промежуток уведомлений из профиля, напоминание уходит на границу промежутка:
// утро – в час «с», вечер – в час «до».
import { and, desc, eq, lte } from "drizzle-orm";

import { hasAccess } from "@/entities/access/server";
import { DEFAULT_TIME_ZONE, localDay, localHour } from "@/entities/daily-phrase/model/zoned-time";
import { isInTheApp, countsAsMorningActivity, reminderDueNow } from "@/entities/person-settings/model/reminder-time";
import type { ContactPerson } from "@/shared/auth/contact";
import { APP_NAME } from "@/shared/config/brand";
import { routes } from "@/shared/config/routes";
import { db, personSettings, practiceMark, practiceReminderDelivery, pushSubscription, user } from "@/shared/db";
import { sendPushToUser } from "@/shared/push/subscriptions.server";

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

const texts = {
  morning: "Начните день с внутренней настройки.",
  evening: "Время для размышления.",
} as const;

type Part = keyof typeof texts;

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
    const due: Part[] = [];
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

async function sendReminder(person: Recipient, part: Part, day: string, now: Date): Promise<boolean> {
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

  const delivered = await sendPushToUser(
    person.id,
    { title: APP_NAME, body: texts[part], url: routes.program, topic: part },
    "person",
  );
  if (delivered === 0) return false;
  await db
    .insert(practiceReminderDelivery)
    .values({ userId: person.id, day, part, sentAt: now })
    .onConflictDoNothing();
  return true;
}
