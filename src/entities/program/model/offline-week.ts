import type { MyProgram, NavigatorToday } from "../api/my-program.server";
import { strengthProgress } from "./strength";
import { weekDays } from "./program-day";

export type DailyPractices = Pick<MyProgram, "morning" | "evening" | "weekly" | "awareness">;
// Меняем только при несовместимых изменениях расписания. В старых копиях шаг зависел от прочтений.
export const calendarVersion = 2;
export type OfflineWeek = {
  calendarVersion?: number;
  base: MyProgram;
  messages: NavigatorToday[];
  days: { date: string; season: MyProgram["season"]; backgrounds: MyProgram["backgrounds"] }[];
  variants: Record<string, DailyPractices[]>;
};

/** Посещения двигают практики, дата определяет часть послания. */
export function programFromWeek(pack: OfflineWeek, today: string, visits: string[], reads: string[]): MyProgram | undefined {
  if (pack.calendarVersion !== calendarVersion) return;
  const { base } = pack;
  const offset = pack.days.findIndex(item => item.date === today);
  const day = pack.days[offset];
  if (!day) return;
  const dates = new Set(pack.days.map(item => item.date));
  const progress = new Set(visits.filter(date => dates.has(date) && date > base.today && date <= today));
  if (today > base.today) progress.add(today);
  const completed = new Set(reads.filter(date => dates.has(date) && date <= today));
  if (base.navigator?.read) completed.add(base.today);
  const message = pack.messages[offset];
  const practices = pack.variants[day.season.elementId]?.[progress.size];
  if (!practices) return;
  const days = weekDays(today);
  const week = days.map(date => ({
    day: date, done: completed.has(date) || base.week.some(item => item.day === date && item.done),
  }));
  const weekly = practices.weekly.map(item => {
    const old = base.weekly.find(previous => previous.id === item.id);
    if (item.strength) {
      const dates = old?.strengthDays ?? (old?.doneOn ? [old.doneOn] : []);
      return { ...item, ...strengthProgress(today, dates.filter(date => days.includes(date))) };
    }
    return { ...item, doneOn: old?.doneOn && days.includes(old.doneOn) ? old.doneOn : null };
  });
  return {
    ...base,
    ...(today === base.today ? {} : { ...practices, weekly }),
    today, week, programDay: base.programDay + progress.size,
    confirmedWeekDays: week.filter(item => item.done).length,
    navigator: message ? { ...message, read: completed.has(today) } : null,
    season: day.season, backgrounds: day.backgrounds,
    elementVideo: day.season.elementId === base.season.elementId ? base.elementVideo : null,
  };
}
