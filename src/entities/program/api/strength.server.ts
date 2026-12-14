import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";

import { getPersonTypes } from "@/entities/person-type";
import { assertStaff } from "@/shared/auth/assert-admin";
import { db, practice, strengthExcerpt, strengthMeditation, strengthPlan, strengthQuality } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";
import { emptyMeditation, legacyStrengthTitle, strengthTitle, type StrengthPlan } from "../model/strength";

export async function listStrengthPlans() {
  return db.transaction(async (tx) => {
    const plans = await tx.select().from(strengthPlan);
    const result = new Map<string, StrengthPlan>();
    if (!plans.length) return result;
    const meditations = await tx.select().from(strengthMeditation).orderBy(asc(strengthMeditation.position));
    const qualities = await tx.select().from(strengthQuality);
    const excerpts = await tx.select().from(strengthExcerpt);
    for (const plan of plans) {
      result.set(plan.practiceId, {
        revision: plan.revision,
        instructions: plan.instructions,
        meditations: meditations.filter((row) => row.practiceId === plan.practiceId).map((row) => {
          const item = emptyMeditation();
          item.weeks = row.weeks;
          for (const q of qualities) {
            if (q.meditationId === row.id) item.qualities[q.typeId] = q.quality;
          }
          for (const excerpt of excerpts) {
            if (excerpt.meditationId === row.id) {
              item.excerpts[excerpt.week - 1] = { title: excerpt.title, body: excerpt.body };
            }
          }
          return item;
        }),
      });
    }
    return result;
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

function invalid(): never {
  throw new AppError("invalid_meditation", "Проверьте задание, длительность и поля медитаций.");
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
  const { revision, meditations } = input;
  const instructions = field(input.instructions);
  if (!instructions || (revision !== null && typeof revision !== "string") ||
      !Array.isArray(meditations) || !meditations.length) invalid();
  return {
    instructions,
    revision,
    meditations: meditations.map((value: unknown) => {
      const row = asRecord(value);
      const { weeks, excerpts } = row;
      if (typeof weeks !== "number" || ![2, 3, 4].includes(weeks) ||
          !Array.isArray(excerpts) || excerpts.length !== 4) invalid();
      const item = emptyMeditation();
      item.weeks = weeks;
      const qualities = asRecord(row.qualities);
      for (const type of getPersonTypes()) {
        item.qualities[type.id] = field(qualities[type.id] ?? "");
      }
      item.excerpts = excerpts.map((entry: unknown) => {
        const excerpt = asRecord(entry);
        return { title: field(excerpt.title), body: field(excerpt.body) };
      });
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
    for (const [index, item] of plan.meditations.entries()) {
      const [row] = await tx.insert(strengthMeditation)
        .values({ practiceId, position: index + 1, weeks: item.weeks }).returning();
      const qualities = Object.entries(item.qualities).filter(([, quality]) => quality)
        .map(([typeId, quality]) => ({ meditationId: row.id, typeId, quality }));
      if (qualities.length) await tx.insert(strengthQuality).values(qualities);
      // Сохраняем и временно скрытые недели, если срок сократили.
      const excerpts = item.excerpts.map((excerpt, i) => ({ meditationId: row.id, week: i + 1, ...excerpt }))
        .filter((entry) => entry.title || entry.body);
      if (excerpts.length) await tx.insert(strengthExcerpt).values(excerpts);
    }
    return { revision };
  });
}
