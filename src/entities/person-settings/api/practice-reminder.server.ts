// Напоминания о практиках в главное приложение. Только серверный код.
// Утро – в 8:00 по часам телефона, вечер – в 20:00. Часы в профиле не выбираются.
import { and, eq } from "drizzle-orm";

import { hasAccess } from "@/entities/access/server";
import { DEFAULT_TIME_ZONE, localDay, localHour } from "@/entities/daily-phrase/model/zoned-time";
import type { ContactPerson } from "@/shared/auth/contact";
import { APP_NAME } from "@/shared/config/brand";
import { routes } from "@/shared/config/routes";
import { db, personSettings, practiceReminderDelivery, pushSubscription, user } from "@/shared/db";
import { sendPushToUser } from "@/shared/push/subscriptions.server";

const MORNING_HOUR = 8;
const EVENING_HOUR = 20;

const texts = {
  morning: "Практика дня ждёт вас.",
  evening: "Время размышления или медитации.",
} as const;

type Part = keyof typeof texts;

/**
 * Отправить утренние и вечерние напоминания тем, кто включил их и разрешил уведомления
 * в главном приложении. Проверка идёт раз в несколько минут: уходит один раз за этот час.
 * Возвращает, сколько напоминаний ушло.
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
      timeZone: personSettings.timeZone,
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
    const due: Part[] = [];
    // Нет строки настроек – утро включено, вечер выключен.
    if (hour === MORNING_HOUR && person.morningReminder !== false) due.push("morning");
    if (hour === EVENING_HOUR && person.eveningReminder === true) due.push("evening");
    for (const part of due) {
      try {
        if (await sendReminder(person, part, localDay(now, timeZone), now)) sentCount++;
      } catch (error) {
        console.error("Напоминание о практике не отправлено", error);
      }
    }
  }
  return sentCount;
}

type Recipient = ContactPerson & { id: string; role: string | null };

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

  const delivered = await sendPushToUser(person.id, { title: APP_NAME, body: texts[part], url: routes.program }, "person");
  if (delivered === 0) return false;
  await db
    .insert(practiceReminderDelivery)
    .values({ userId: person.id, day, part, sentAt: now })
    .onConflictDoNothing();
  return true;
}
