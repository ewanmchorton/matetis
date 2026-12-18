import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { db, navigatorRead, practiceMark, programStart } from "@/shared/db";

import { clearDatabase, createPerson } from "../../../../tests/people";
import { getCompanionStages, getMyCompanion, markMyCompanionSeen } from "./companion.server";
import { getCompanionText, listCompanionTexts, saveCompanionText } from "./companion-text.server";
import { enterProgram } from "./program-visits.server";
import { savePractice } from "./program-content.server";

// Металл 2026 без заданной даты: с 1 по 30 ноября – 30 дней.
const now = new Date("2026-11-10T12:00:00+03:00");

let anna: string;
let smile: string;
let manager: string;

async function mark(...days: string[]) {
  await db.insert(practiceMark).values(days.map((day) => ({ userId: anna, practiceId: smile, day })));
}

beforeEach(async () => {
  await clearDatabase();
  manager = await createPerson("Мария", "content_manager");
  anna = await createPerson("Анна");
  smile = (await savePractice(manager, { title: "Улыбка", frequency: "daily", daypart: "morning", position: 1 })).id;
});

describe("Тексты спутника", () => {
  it("отдаёт 30 пар и сохраняет каждое состояние для каждой стихии отдельно", async () => {
    const entries = await listCompanionTexts(manager);
    expect(entries).toHaveLength(30);
    expect(new Set(entries.map(({ element, stage }) => element + stage)).size).toBe(30);
    const changed = entries.map((entry) => ({
      ...entry, title: `Стихия ${entry.element}`, text: `Состояние ${entry.stage}`,
    }));
    for (const entry of changed) await saveCompanionText(manager, entry);
    const admin = await createPerson("Иван", "admin");
    expect(await listCompanionTexts(admin)).toEqual(changed);
    await saveCompanionText(admin, entries[0]);
    expect(await getCompanionText(entries[0].element, entries[0].stage)).toBeUndefined();
    expect(await listCompanionTexts(manager)).toEqual([entries[0], ...changed.slice(1)]);
  });

  it("на экранах новой стихии и превращения использует тексты активной стихии", async () => {
    await db.insert(programStart).values({ userId: anna, startedOn: "2026-10-01" });
    await mark("2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09", "2026-11-10");
    const first = { title: "Новый цикл", text: "Приходит Металл" };
    const second = { title: "Раскрытие", text: "Вы меняетесь" };
    await saveCompanionText(manager, { element: "metal", stage: 1, ...first });
    await saveCompanionText(manager, { element: "metal", stage: 2, ...second });
    await saveCompanionText(manager, { element: "water", stage: 2, ...first });
    expect((await getMyCompanion(anna, now)).screen).toEqual({ kind: "new-period", elementId: "metal", copy: first });
    await markMyCompanionSeen(anna, now);
    expect((await getMyCompanion(anna, now)).screen).toEqual({ kind: "transition", from: 1, to: 2, copy: second });
    await markMyCompanionSeen(anna, now);
    await saveCompanionText(manager, { element: "metal", stage: 2, ...first });
    expect((await getMyCompanion(anna, now)).screen).toBeNull();
  });

  it("не даёт участникам менять тексты и отклоняет некорректные поля", async () => {
    const entry = { element: "fire", stage: 6, title: "Огонь", text: "Пробуждение" };
    await expect(listCompanionTexts(anna)).rejects.toMatchObject({ code: "forbidden" });
    await expect(saveCompanionText(anna, entry)).rejects.toMatchObject({ code: "forbidden" });
    for (const fields of [{ element: "ice" }, { stage: 7 }, { stage: 1.5 }, { title: " " }, { text: null }]) {
      await expect(saveCompanionText(manager, { ...entry, ...fields })).rejects.toThrow();
    }
    expect(await getCompanionText("fire", 6)).toBeUndefined();
  });
});

describe("Спутник", () => {
  it("кто не начинал программу – в первом состоянии и без экранов", async () => {
    expect((await getCompanionStages([anna], now)).get(anna)).toBe(1);
    expect(await getMyCompanion(anna, now)).toEqual({ stage: 1, screen: null });
  });

  it("знакомит со спутником один раз, начиная со второго дня программы", async () => {
    await db.insert(programStart).values({ userId: anna, startedOn: "2026-11-09" });
    const firstDay = new Date("2026-11-09T12:00:00+03:00");
    expect(await getMyCompanion(anna, firstDay)).toEqual({ stage: 1, screen: null });
    await enterProgram(anna, "2026-11-09");
    await enterProgram(anna, "2026-11-10");
    expect(await getMyCompanion(anna, now)).toEqual({ stage: 1, screen: { kind: "intro" } });
    await markMyCompanionSeen(anna, now);
    expect(await getMyCompanion(anna, now)).toEqual({ stage: 1, screen: null });
  });

  it("растёт по дням с практикой и показывает превращение один раз", async () => {
    await db.insert(programStart).values({ userId: anna, startedOn: "2026-11-01" });
    await enterProgram(anna, "2026-11-01");
    await enterProgram(anna, "2026-11-02");
    await markMyCompanionSeen(anna, new Date("2026-11-02T12:00:00+03:00"));
    // 1 ноября – неделя из одного дня, 2–6 ноября – полная неделя, 9–10 ноября – 2 дня из 5.
    await mark("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09");
    await db.insert(navigatorRead).values({ userId: anna, day: "2026-11-10" });

    expect(await getMyCompanion(anna, now)).toEqual({ stage: 3, screen: { kind: "transition", from: 1, to: 3 } });
    await markMyCompanionSeen(anna, now);
    expect(await getMyCompanion(anna, now)).toEqual({ stage: 3, screen: null });
  });

  it("снятые отметки уменьшают состояние, но экран не повторяется", async () => {
    await db.insert(programStart).values({ userId: anna, startedOn: "2026-11-01" });
    await enterProgram(anna, "2026-11-01");
    await enterProgram(anna, "2026-11-02");
    await markMyCompanionSeen(anna, new Date("2026-11-02T12:00:00+03:00"));
    await mark("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06");
    await markMyCompanionSeen(anna, now);
    await db.delete(practiceMark).where(eq(practiceMark.userId, anna));
    expect(await getMyCompanion(anna, now)).toEqual({ stage: 1, screen: null });

    await mark("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06");
    expect((await getMyCompanion(anna, now)).screen).toBeNull();
  });

  it("кто был в программе в прошлой стихии – сначала экран новой стихии", async () => {
    await db.insert(programStart).values({ userId: anna, startedOn: "2026-10-01" });
    await mark("2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09", "2026-11-10");

    expect((await getMyCompanion(anna, now)).screen).toEqual({ kind: "new-period", elementId: "metal" });
    await markMyCompanionSeen(anna, now);
    expect((await getMyCompanion(anna, now)).screen).toEqual({ kind: "transition", from: 1, to: 2 });
  });

  it("отметки прошлой стихии в новой не считаются", async () => {
    await db.insert(programStart).values({ userId: anna, startedOn: "2026-10-01" });
    await mark("2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31");
    expect((await getMyCompanion(anna, now)).stage).toBe(1);
  });
});
