import { localDay, localHour } from "@/entities/daily-phrase/model/zoned-time";

/** Ближайшая пятиминутная граница по часам, включая начало каждого часа. */
export function nextReminderDelay(nowMs: number): number {
  const interval = 5 * 60 * 1000;
  return interval - (nowMs % interval);
}

/**
 * Напоминание уходит только в тот час по часам телефона, на который оно назначено.
 * Если этот час уже прошёл, днём и вечером оно не досылается.
 */
export function reminderDueNow(hour: number, slot: number): boolean {
  return hour === slot;
}

/** Для утреннего напоминания учитываем действия с 03:00 по часам человека. */
export function countsAsMorningActivity(activityAt: Date | null, now: Date, timeZone: string): boolean {
  if (!activityAt || activityAt > now) return false;
  return localDay(activityAt, timeZone) === localDay(now, timeZone) && localHour(activityAt, timeZone) >= 3;
}

/** Сколько времени после последнего захода ещё считаем, что человек в приложении. Проверка уведомлений идёт раз в 5 минут. */
export const IN_APP_MS = 6 * 60 * 1000;

/** Человек сейчас в приложении: последний заход был только что. */
export function isInTheApp(openedAt: Date | null, now: Date): boolean {
  if (!openedAt) return false;
  const age = now.getTime() - openedAt.getTime();
  return age >= 0 && age < IN_APP_MS;
}
