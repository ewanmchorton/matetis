import { and, eq, lte } from "drizzle-orm";

import { db, programStart, programVisit } from "@/shared/db";

import { programDayNumber } from "../model/program-day";

type Start = typeof programStart.$inferSelect;

/** До даты перехода действовало календарное расписание. Новые участники начинают с нуля. */
export function legacyDays(start: Start, today: string) {
  if (!start.trackingFrom) return 0;
  return Math.min(programDayNumber(start.startedOn, today), programDayNumber(start.startedOn, start.trackingFrom) - 1);
}

export async function visitDays(userId: string, today: string) {
  const rows = await db.select({ day: programVisit.day }).from(programVisit)
    .where(and(eq(programVisit.userId, userId), lte(programVisit.day, today)));
  return rows.map(({ day }) => day);
}

export function visitNumber(start: Start, visits: string[], today: string) {
  return Math.max(1, legacyDays(start, today) + visits.filter((day) => day <= today).length);
}

export async function enterProgram(userId: string, today: string) {
  await db.insert(programStart).values({ userId, startedOn: today }).onConflictDoNothing();
  await db.insert(programVisit).values({ userId, day: today }).onConflictDoNothing();
}
