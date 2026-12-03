import { localDay } from "@/entities/daily-phrase/model/zoned-time";

/**
 * Напоминание уходит только в тот час по часам телефона, на который оно назначено.
 * Если этот час уже прошёл, днём и вечером оно не досылается.
 */
export function reminderDueNow(hour: number, slot: number): boolean {
  return hour === slot;
}

/** Человек уже сам открывал приложение в этот день по своим часам. */
export function openedTheAppToday(openedAt: Date | null, now: Date, timeZone: string): boolean {
  if (!openedAt) return false;
  return localDay(openedAt, timeZone) === localDay(now, timeZone);
}

/** Сколько времени после последнего захода ещё считаем, что человек в приложении. Проверка уведомлений идёт раз в 5 минут. */
export const IN_APP_MS = 6 * 60 * 1000;

/** Человек сейчас в приложении: последний заход был только что. */
export function isInTheApp(openedAt: Date | null, now: Date): boolean {
  if (!openedAt) return false;
  const age = now.getTime() - openedAt.getTime();
  return age >= 0 && age < IN_APP_MS;
}
