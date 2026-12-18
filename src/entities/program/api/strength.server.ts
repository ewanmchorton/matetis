import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";

import { getPersonTypes } from "@/entities/person-type";
import { assertStaff } from "@/shared/auth/assert-admin";
import { db, practice, strengthExcerpt, strengthMeditation, strengthPlan, strengthQuality } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";
import { emptyStrengthWeek, legacyStrengthTitle, strengthTitle, type StrengthPlan } from "../model/strength";

export async function listStrengthPlans() {
  return db.transaction(async (tx) => {
    const plans = await tx.select().from(strengthPlan);
    const result = new Map<string, StrengthPlan>();
    if (!plans.length) return result;
    const groups = await tx.select().from(strengthMeditation).orderBy(asc(strengthMeditation.position));
    const qualities = await tx.select().from(strengthQuality);
    const excerpts = await tx.select().from(strengthExcerpt).orderBy(asc(strengthExcerpt.week));
    for (const plan of plans) {
      const weeks: StrengthPlan["weeks"] = [];
      const drafts: StrengthPlan["weeks"] = [];
      for (const group of groups) {
        if (group.practiceId !== plan.practiceId) continue;
        // Старые блоки на 2–4 недели раскрываем без перезаписи исходных данных.
        const byType = Object.fromEntries(qualities.filter(q => q.meditationId === group.id)
          .map(q => [q.typeId, q.quality]));
        const slots = Array.from({ length: group.weeks }, () => ({
          ...emptyStrengthWeek(), qualities: { ...byType },
        }));
        for (const { meditationId, week, title, body } of excerpts) {
          if (meditationId !== group.id) continue;
          if (week <= group.weeks) slots[week - 1].excerpt = { title, body };
          // Отрывки, скрытые при сокращении срока, оставляем в конце без публикации.
          else drafts.push({ qualities: {}, excerpt: { title, body } });
        }
        weeks.push(...slots);
      }
      result.set(plan.practiceId, {
        revision: plan.revision, instructions: plan.instructions, weeks: [...weeks, ...drafts],
      });
    }
    return result;
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

function invalid(): never {
  throw new AppError("invalid_meditation", "Проверьте общее задание и поля недель.");
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function field(value: unknown) {
  if (typeof value !== "string") invalid();
  return value.trim();
}

function parsePlan(input: Record<string, unknown>): StrengthPlan {
  const { revision, weeks } = input;
  const instructions = field(input.instructions);
  if (!instructions || (revision !== null && typeof revision !== "string") ||
      !Array.isArray(weeks) || !weeks.length) invalid();
  return {
    instructions,
    revision,
    weeks: weeks.map((value: unknown) => {
      const row = asRecord(value);
      const item = emptyStrengthWeek();
      const qualities = asRecord(row.qualities);
      for (const type of getPersonTypes()) {
        item.qualities[type.id] = field(qualities[type.id] ?? "");
      }
      const excerpt = asRecord(row.excerpt);
      item.excerpt = { title: field(excerpt.title), body: field(excerpt.body) };
      return item;
    }),
  };
}

export async function saveStrengthPlan(viewerId: string, input: Record<string, unknown>) {
  await assertStaff(viewerId);
  const plan = parsePlan(input);
  return db.transaction(async (tx) => {
    // Сериализуем и первое создание практики, когда блокировки строки ещё нет.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('strength_plan'))`);
    let [parent] = await tx.select().from(practice).where(and(
      eq(practice.frequency, "weekly"),
      sql`lower(${practice.title}) in (lower(${strengthTitle}), lower(${legacyStrengthTitle}))`,
    )).limit(1);
    if (!parent) {
      [parent] = await tx.insert(practice).values({
        title: strengthTitle, frequency: "weekly", position: 6, opensOnDay: 8, alternation: "first",
      }).returning();
    }
    const practiceId = parent.id;
    const [existing] = await tx.select().from(strengthPlan).where(eq(strengthPlan.practiceId, practiceId));
    if ((existing?.revision ?? null) !== plan.revision) {
      throw new AppError("conflict", "Медитации уже изменены. Обновите страницу и проверьте правки.");
    }
    const revision = randomUUID();
    const values = { instructions: plan.instructions, revision };
    await tx.insert(strengthPlan).values({ practiceId, ...values })
      .onConflictDoUpdate({ target: strengthPlan.practiceId, set: values });
    await tx.delete(strengthMeditation).where(eq(strengthMeditation.practiceId, practiceId));
    for (const [index, item] of plan.weeks.entries()) {
      const [row] = await tx.insert(strengthMeditation)
        .values({ practiceId, position: index + 1, weeks: 1 }).returning();
      const qualities = Object.entries(item.qualities).filter(([, quality]) => quality)
        .map(([typeId, quality]) => ({ meditationId: row.id, typeId, quality }));
      if (qualities.length) await tx.insert(strengthQuality).values(qualities);
      if (item.excerpt.title || item.excerpt.body) {
        await tx.insert(strengthExcerpt).values({ meditationId: row.id, week: 1, ...item.excerpt });
      }
    }
    return { revision };
  });
}
