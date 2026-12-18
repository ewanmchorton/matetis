import { beforeEach, describe, expect, it } from "vitest";

import { saveMyBirthDate } from "@/entities/birth-reading/server";
import { updateMySettings } from "@/entities/person-settings/server";
import { saveMyTypeTest } from "@/entities/type-test-attempt/server";
import { db, programStart, navigatorRead, strengthPlan, strengthMeditation, strengthQuality, strengthExcerpt } from "@/shared/db";

import { clearDatabase, createPerson } from "../../../../tests/people";
import { readProgramAudio, saveProgramAudio } from "./practice-audio.server";
import { listMyJournal } from "./journal.server";
import {
  getMyNavigator,
  getMyNote,
  getMyProgram,
  getStartedProgram,
  markElementVideoSeen,
  markNavigatorRead,
  deferWelcomeVideo,
  markWelcomeVideoSeen,
  saveMyNote,
  setPracticeDone,
} from "./my-program.server";
import {
  listPracticesForStaff,
  listProgramVideosForStaff,
  saveNavigatorMessage,
  savePractice,
  savePracticeStart,
  ensureSectionPractice,
  saveProgramVideo,
} from "./program-content.server";

import { programFromWeek } from "../model/offline-week";
import { offlineWeek } from "./my-program.server";
import { enterProgram, visitDays } from "./program-visits.server";
import { saveStrengthPlan } from "./strength.server";
import { emptyStrengthWeek } from "../model/strength";

async function visitThrough(userId: string, last: number) {
  for (let n = 1; n <= last; n++) await enterProgram(userId, day(n).toISOString().slice(0, 10));
}

const HEALER = "t1";
const IDEALIST = "t2";
/** Пятница, 25 декабря 2026, полдень по Минску – первый день человека в программе. */
const start = new Date("2026-12-25T12:00:00+03:00");
const DAY_MS = 24 * 60 * 60 * 1000;
const day = (programDay: number) => new Date(start.getTime() + (programDay - 1) * DAY_MS);

let manager: string;
let anna: string;

const part = (n: number, tasks: [string | null, string | null] = [`задание ${n * 2 - 1}`, null]) => ({
  title: `Заголовок ${n}`,
  body: `Текст ${n}`,
  firstDayTask: tasks[0],
  secondDayTask: tasks[1],
});

const message = (masterName: string, overrides: Record<string, unknown> = {}) => ({
  title: `Послание ${masterName}`,
  masterName,
  givenOn: "2006-07-04",
  intro: "Вступление",
  closing: "Завершение",
  day7Task: "Задание 7-го дня",
  typeIds: [HEALER],
  parts: [part(1, [`${masterName}: задание 1`, `${masterName}: задание 2`]), part(2), part(3)],
  ...overrides,
});

async function addMessage(masterName: string, position: number, typeIds = [HEALER]) {
  return saveNavigatorMessage(manager, message(masterName, { position, typeIds }));
}

beforeEach(async () => {
  await clearDatabase();
  manager = await createPerson("Мария", "content_manager");
  anna = await createPerson("Анна");
  await saveMyTypeTest(anna, { group1: "В", group2: "1" });
});

describe("Наполнение программы", () => {
  it("день старта осознания общий для вариантов, первая неделя длится семь заходов", async () => {
    const row = await savePractice(manager, {
      title: "Осознания мастеров", frequency: "awareness", spanWeeks: 1,
      variants: [{ body: "Первое", typeIds: [HEALER] }, { body: "Второе", typeIds: [HEALER] }],
    });
    const [before] = await listPracticesForStaff(manager);
    await expect(savePracticeStart(anna, { id: row.id, opensOnDay: 4 })).rejects.toThrow("сотрудникам");
    for (const opensOnDay of [0, -1, 1.5, 32768, undefined]) {
      await expect(savePracticeStart(manager, { id: row.id, opensOnDay })).rejects.toThrow("целый день");
    }
    await visitThrough(anna, 3);
    await savePracticeStart(manager, { id: row.id, opensOnDay: 4 });
    expect(await listPracticesForStaff(manager)).toEqual([{ ...before, opensOnDay: 4 }]);
    expect((await getMyProgram(anna, day(3))).awareness).toEqual([]);
    expect((await getMyProgram(anna, day(4))).awareness[0].body).toBe("Первое");
    await visitThrough(anna, 10);
    expect((await getMyProgram(anna, day(10))).awareness[0].body).toBe("Первое");
    expect((await getMyProgram(anna, day(11))).awareness[0].body).toBe("Второе");
  });

  it("старт можно задать до наполнения и сохранить при добавлении материалов", async () => {
    const section = { title: "Прогулка без телефона", frequency: "weekly" };
    const [saved, created] = await Promise.all([
      savePracticeStart(manager, { ...section, opensOnDay: 6 }),
      ensureSectionPractice(manager, { ...section, opensOnDay: 15 }),
    ]);
    expect(saved.id).toBe(created.id);
    expect(await listPracticesForStaff(manager)).toMatchObject([{ opensOnDay: 6 }]);
  });

  it("медитация на Силу начинает с первого отрывка в назначенный день, сохраняя все материалы", async () => {
    const existing = await savePractice(manager, { title: "Медитация на качество силы", frequency: "weekly", alternation: "first", opensOnDay: 8 });
    const meditation = emptyStrengthWeek();
    meditation.qualities.t1 = "Согласованность";
    meditation.excerpt = { title: "Начало", body: "Первый текст" };
    const plan = { instructions: "Задание", weeks: [meditation] };
    const { revision } = await saveStrengthPlan(manager, { ...plan, revision: null });
    const [practice] = await listPracticesForStaff(manager);
    expect(practice).toMatchObject({ id: existing.id, title: "Медитация на качество персональной силы" });
    await savePractice(manager, {
      title: "Медитация на слабую стихию", frequency: "weekly", body: "Стихия",
      alternation: "second", opensOnDay: 1, spanWeeks: 2,
    });
    await savePracticeStart(manager, { id: practice.id, opensOnDay: 8 });
    await saveStrengthPlan(manager, { ...plan, revision });
    await visitThrough(anna, 7);
    expect((await getMyProgram(anna, day(7))).weekly.map((item) => item.body)).toEqual(["Стихия"]);
    expect((await getMyProgram(anna, day(8))).weekly).toMatchObject([
      { title: "Медитация на качество персональной силы", body: "Задание", strength: { quality: "Согласованность", excerpt: meditation.excerpt } },
    ]);
  });

  it("медитация – три разных дня, отмена только за сегодня и сброс в понедельник", async () => {
    const meditation = emptyStrengthWeek();
    meditation.qualities.t1 = "Согласованность";
    meditation.excerpt = { title: "Начало", body: "Текст" };
    await saveStrengthPlan(manager, { instructions: "Задание", weeks: [meditation], revision: null });
    await visitThrough(anna, 10);
    const read = async (n: number) => (await getMyProgram(anna, day(n))).weekly[0];
    const { id } = await read(11);
    const mark = (n: number, done = true) => setPracticeDone(anna, id, done, day(n));
    await mark(11);
    await mark(11);
    expect((await read(11)).strengthDays).toHaveLength(1);
    expect((await read(12)).doneOn).toBeNull();
    await mark(12);
    await mark(12, false);
    expect((await read(12)).strengthDays).toEqual(["2027-01-04"]);
    await mark(12);
    expect((await read(13)).doneOn).toBeNull();
    await mark(13);
    expect((await read(14)).doneOn).toBe("2027-01-06");
    expect(await read(18)).toMatchObject({ doneOn: null, strengthDays: [] });
  });

  it("качество и общий отрывок меняются вместе через семь посещений", async () => {
    const first = emptyStrengthWeek();
    first.qualities = { t1: "Согласованность", t2: "Тактичность" };
    first.excerpt = { title: "Начало", body: "Первый текст" };
    const second = emptyStrengthWeek();
    second.qualities = { t1: "Другое качество", t2: "Усердие" };
    second.excerpt = { title: "Продолжение", body: "Второй текст" };
    const plan = { revision: null, instructions: "Общее задание", weeks: [first, second] };
    await expect(saveStrengthPlan(anna, plan)).rejects.toThrow("сотрудникам");
    const { revision } = await saveStrengthPlan(manager, plan);
    await expect(saveStrengthPlan(manager, plan)).rejects.toThrow("уже изменены");
    const [practice] = await listPracticesForStaff(manager);
    expect(practice.strength?.revision).toBe(revision);
    expect(practice.strength?.weeks).toHaveLength(2);
    const vera = await createPerson("Вера");
    await saveMyTypeTest(vera, { group1: "В", group2: "2" });
    for (const id of [anna, vera]) await visitThrough(id, 8);
    const [current] = (await getMyProgram(anna, day(8))).weekly;
    expect(current.strength).toEqual({ quality: "Согласованность", excerpt: first.excerpt });
    expect(current.body).toBe(plan.instructions);
    expect(current.meditationWeeks).toBeUndefined();
    expect((await getMyProgram(vera, day(8))).weekly[0].strength)
      .toEqual({ quality: "Тактичность", excerpt: first.excerpt });
    expect((await getMyProgram(vera, day(30))).weekly[0].strength?.excerpt).toEqual(first.excerpt);
    await visitThrough(anna, 15);
    expect((await getMyProgram(anna, day(15))).weekly[0].strength)
      .toEqual({ quality: "Другое качество", excerpt: second.excerpt });
    const maria = await createPerson("Мария");
    await saveMyTypeTest(maria, { group1: "В", group2: "2" });
    await visitThrough(maria, 15);
    expect((await getMyProgram(maria, day(15))).weekly[0].strength)
      .toEqual({ quality: "Усердие", excerpt: second.excerpt });
    await visitThrough(anna, 22);
    expect((await getMyProgram(anna, day(22))).weekly[0].strength).toEqual(current.strength);
  });

  it("старые блоки раскрываются в независимые недели, скрытые отрывки сохраняются черновиками", async () => {
    const { id } = await savePractice(manager, { title: "Медитация на качество силы", frequency: "weekly", alternation: "first", opensOnDay: 8 });
    await db.insert(strengthPlan).values({ practiceId: id, instructions: "Задание" });
    const [first, second] = await db.insert(strengthMeditation).values([
      { practiceId: id, position: 1, weeks: 2 }, { practiceId: id, position: 2, weeks: 4 },
    ]).returning();
    await db.insert(strengthQuality).values([
      { meditationId: first.id, typeId: "t1", quality: "Согласованность" },
      { meditationId: second.id, typeId: "t1", quality: "Усердие" },
    ]);
    await db.insert(strengthExcerpt).values([
      { meditationId: first.id, week: 1, title: "Первый", body: "Текст" },
      { meditationId: first.id, week: 4, title: "Скрытый", body: "Черновик" },
      { meditationId: second.id, week: 4, title: "Шестой", body: "Конец" },
    ]);
    const [saved] = await listPracticesForStaff(manager);
    const plan = saved.strength!;
    expect(plan.weeks.map(w => w.qualities.t1)).toEqual([
      "Согласованность", "Согласованность", "Усердие", "Усердие", "Усердие", "Усердие", undefined,
    ]);
    plan.weeks[1].qualities.t1 = "Тактичность";
    await saveStrengthPlan(manager, plan);
    const [updated] = await listPracticesForStaff(manager);
    expect(updated.strength?.weeks).toEqual(plan.weeks);
    expect(plan.weeks[0].qualities.t1).toBe("Согласованность");
    expect(plan.weeks.map(w => w.excerpt.title)).toEqual(["Первый", "", "", "", "", "Шестой", "Скрытый"]);
  });

  it("пропускает заготовку и чередуется со слабой стихией", async () => {
    const first = emptyStrengthWeek();
    first.qualities.t1 = "Согласованность";
    await saveStrengthPlan(manager, { revision: null, instructions: "Задание", weeks: [first, emptyStrengthWeek()] });
    await savePractice(manager, {
      title: "Медитация на слабую стихию", frequency: "weekly", opensOnDay: 8,
      alternation: "second", spanWeeks: 2, body: "Слабая стихия",
    });
    await visitThrough(anna, 22);
    expect((await getMyProgram(anna, day(22))).weekly.map((item) => item.body)).toEqual(["Слабая стихия"]);
    await visitThrough(anna, 29);
    expect((await getMyProgram(anna, day(29))).weekly.map((item) => item.strength?.quality)).toEqual(["Согласованность"]);
  });

  it("предпросмотр до первого входа не начинает программу", async () => {
    expect(await getStartedProgram(anna)).toBeNull();
    expect(await getStartedProgram(anna)).toBeNull();
    await getMyProgram(anna);
    expect(await getStartedProgram(anna)).toMatchObject({ userId: anna, programDay: 1 });
  });

  it("сохранённое видео «Целительные звуки» доступно в вечерней практике с 4-го дня", async () => {
    const input = { title: "Целительные звуки", frequency: "daily", daypart: "evening", opensOnDay: 4 };
    const row = await savePractice(manager, input);
    expect((await getMyProgram(anna, day(1))).evening).toHaveLength(0);
    await visitThrough(anna, 4);
    expect((await getMyProgram(anna, day(4))).evening[0]).toMatchObject({ hasVideo: false, videoUrl: null });
    await savePractice(manager, { ...input, id: row.id, videoUrl: "https://youtu.be/abcd1234_ef" });
    expect((await getMyProgram(anna, day(4))).evening[0]).toMatchObject({
      hasVideo: true,
      videoUrl: "https://youtu.be/abcd1234_ef",
    });
  });

  it("новый текст ежедневной практики появляется в программе, а прикреплённое аудио сохраняется", async () => {
    const input = { title: "Внутренняя улыбка", frequency: "daily", daypart: "morning", body: "Первый текст" };
    const row = await savePractice(manager, input);
    try {
      const file = new File(["ID3"], "smile.mp3", { type: "audio/mpeg" });
      await saveProgramAudio(manager, row.id, file);
      await getMyProgram(anna, start);
      await savePractice(manager, { ...input, id: row.id, body: "Новый текст" });
      const program = await getMyProgram(anna, start);
      expect(program.morning.find((item) => item.id === row.id)).toMatchObject({
        body: "Новый текст",
        programAudio: true,
      });
      const audio = await readProgramAudio(row.id);
      expect(audio?.data.toString()).toBe("ID3");
      expect(audio?.type).toBe("audio/mpeg");
    } finally {
      await saveProgramAudio(manager, row.id, null, true);
    }
    expect(await readProgramAudio(row.id)).toBeNull();
  });

  it("контент-менеджер добавляет ежедневную практику утром или вечером и еженедельную", async () => {
    await savePractice(manager, { title: "Улыбка", frequency: "daily", daypart: "morning", position: 2 });
    await savePractice(manager, { title: "Полный цикл зарядки", frequency: "weekly", position: 1 });
    const titles = (await listPracticesForStaff(manager)).map((item) => item.title);
    expect(titles).toEqual(["Улыбка", "Полный цикл зарядки"]);
  });

  it("у ежедневной практики нужно выбрать утро или вечер", async () => {
    await expect(savePractice(manager, { title: "Улыбка", frequency: "daily" })).rejects.toThrow("утро или вечер");
  });

  it("обычный человек практики не добавляет", async () => {
    await expect(savePractice(anna, { title: "Улыбка", frequency: "weekly" })).rejects.toThrow("только сотрудникам");
  });

  it("послание – три части, у каждой задание первого дня; название, дата, вступление, завершение и тип обязательны", async () => {
    await expect(saveNavigatorMessage(manager, message("Сурия", { parts: [part(1), part(2)] }))).rejects.toThrow(
      "три части",
    );
    await expect(
      saveNavigatorMessage(manager, message("Сурия", { parts: [part(1), part(2, [null, null]), part(3)] })),
    ).rejects.toThrow("части 2");
    await expect(saveNavigatorMessage(manager, message("Сурия", { title: "" }))).rejects.toThrow("название");
    await expect(saveNavigatorMessage(manager, message("Сурия", { givenOn: "4 июля" }))).rejects.toThrow("дату");
    await expect(saveNavigatorMessage(manager, message("Сурия", { closing: "" }))).rejects.toThrow("завершение");
    await expect(saveNavigatorMessage(manager, message("Сурия", { typeIds: [] }))).rejects.toThrow("каким типам");
  });
});

describe("Программа человека", () => {
  beforeEach(async () => {
    await savePractice(manager, { title: "Улыбка", frequency: "daily", daypart: "morning", position: 1 });
    await savePractice(manager, { title: "Целительные звуки", frequency: "daily", daypart: "evening", position: 1, opensOnDay: 4 });
    await savePractice(manager, { title: "Полный цикл зарядки", frequency: "weekly", position: 1 });
  });

  it("в первый день – первый день программы, практики с 4-го дня ещё нет", async () => {
    const program = await getMyProgram(anna, day(1));
    expect(program.programDay).toBe(1);
    expect(program.morning.map((item) => item.title)).toEqual(["Улыбка"]);
    expect(program.evening).toEqual([]);
  });

  it("на 4-й день появляются целительные звуки", async () => {
    await getMyProgram(anna, day(1));
    await visitThrough(anna, 4);
    const program = await getMyProgram(anna, day(4));
    expect(program.programDay).toBe(4);
    expect(program.evening.map((item) => item.title)).toEqual(["Целительные звуки"]);
  });

  it("закрытую практику отметить нельзя", async () => {
    await getMyProgram(anna, day(1));
    const [, sounds] = await listPracticesForStaff(manager);
    await expect(setPracticeDone(anna, sounds.id, true, day(1))).rejects.toThrow("не найдена");
  });

  it("отметка ежедневной практики – на сегодня, назавтра практика снова не отмечена", async () => {
    const program = await getMyProgram(anna, day(1));
    const smile = program.morning[0];
    await setPracticeDone(anna, smile.id, true, day(1));
    expect((await getMyProgram(anna, day(1))).morning[0].doneOn).toBe("2026-12-25");
    expect((await getMyProgram(anna, day(2))).morning[0].doneOn).toBeNull();
  });

  it("еженедельная практика отмечается один раз за неделю", async () => {
    const monday = new Date("2026-12-28T10:00:00+03:00");
    const wednesday = new Date("2026-12-30T10:00:00+03:00");
    const { weekly } = await getMyProgram(anna, monday);
    await setPracticeDone(anna, weekly[0].id, true, monday);
    await setPracticeDone(anna, weekly[0].id, true, wednesday);
    expect((await getMyProgram(anna, wednesday)).weekly[0].doneOn).toBe("2026-12-28");
    // Новая неделя – снова не отмечена.
    expect((await getMyProgram(anna, new Date("2027-01-04T10:00:00+03:00"))).weekly[0].doneOn).toBeNull();
  });

  it("отметку можно снять", async () => {
    const smile = (await getMyProgram(anna, day(1))).morning[0];
    await setPracticeDone(anna, smile.id, true, day(1));
    await setPracticeDone(anna, smile.id, false, day(1));
    expect((await getMyProgram(anna, day(1))).morning[0].doneOn).toBeNull();
  });

  it("буква дня заполняется после первой выполненной практики", async () => {
    const program = await getMyProgram(anna, day(1));
    expect(program.week.find((item) => item.day === "2026-12-25")?.done).toBe(false);
    await setPracticeDone(anna, program.morning[0].id, true, day(1));
    const week = (await getMyProgram(anna, day(1))).week;
    expect(week.map((item) => item.day)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(week.find((item) => item.day === "2026-12-25")?.done).toBe(true);
  });

  it("«сегодня» считается по часам телефона человека", async () => {
    // 20:00 UTC 25 декабря: в Минске ещё 25-е, во Владивостоке уже 26-е.
    const evening = new Date("2026-12-25T20:00:00Z");
    expect((await getMyProgram(anna, evening)).today).toBe("2026-12-25");
    await updateMySettings(anna, { timeZone: "Asia/Vladivostok" });
    const program = await getMyProgram(anna, evening);
    expect(program.today).toBe("2026-12-26");
    expect(program.programDay).toBe(2);
  });

  it("в программе – имя, тип и текст практики, список слабых стихий человеку не отдаётся", async () => {
    await saveMyBirthDate(anna, "1988-03-15");
    const program = await getMyProgram(anna, day(1));
    expect(program.person).toEqual({ name: "Анна", typeName: expect.any(String) });
    expect(program.morning[0]).toMatchObject({ title: "Улыбка", body: "", videoUrl: null });
  });

  it("видео по стихии остаётся отмеченным до конца недели, в следующую зиму снова не просмотрено", async () => {
    expect((await getMyProgram(anna, day(1))).elementVideo).toBeNull();
    await saveProgramVideo(manager, { slot: "water", videoUrl: "https://youtu.be/water", body: "Про Воду" });
    expect((await getMyProgram(anna, day(1))).elementVideo).toEqual({
      videoUrl: "https://youtu.be/water",
      body: "Про Воду",
      seen: false,
      seenThisWeek: false,
    });
    await markElementVideoSeen(anna, day(1));
    expect((await getMyProgram(anna, new Date("2026-12-27T23:59:00+03:00"))).elementVideo).toMatchObject({
      seen: true,
      seenThisWeek: true,
    });
    await markElementVideoSeen(anna, new Date("2026-12-28T00:01:00+03:00"));
    expect((await getMyProgram(anna, new Date("2026-12-28T00:01:00+03:00"))).elementVideo).toMatchObject({
      seen: true,
      seenThisWeek: false,
    });
    // 25 декабря и 20 января – одна зима.
    expect((await getMyProgram(anna, new Date("2027-01-20T12:00:00+03:00"))).elementVideo?.seen).toBe(true);
    expect((await getMyProgram(anna, new Date("2027-12-20T12:00:00+03:00"))).elementVideo?.seen).toBe(false);
  });

  it("запуск приветствия отключает дальнейшие показы", async () => {
    expect((await getMyProgram(anna, day(1))).showWelcomeVideo).toBe(true);
    await markWelcomeVideoSeen(anna);
    await deferWelcomeVideo(anna);
    expect((await getMyProgram(anna, day(2))).showWelcomeVideo).toBe(false);
  });

  it("после первого закрытия есть один повтор, после второго показы закончены", async () => {
    await deferWelcomeVideo(anna);
    await deferWelcomeVideo(anna);
    expect(await getMyProgram(anna, day(2))).toMatchObject({ showWelcomeVideo: true, welcomeReplay: true });
    await markWelcomeVideoSeen(anna);
    expect(await getMyProgram(anna, day(3))).toMatchObject({ showWelcomeVideo: false, welcomeReplay: false });
  });
});

describe("Варианты практик", () => {
  const titles = (items: { title: string; variantId: string | null }[]) => items.map((item) => item.title);
  /** Текст варианта, который человек видит в программе. */
  async function shownBody(practiceTitle: string, variantId: string | null | undefined) {
    const item = (await listPracticesForStaff(manager)).find((entry) => entry.title === practiceTitle);
    return item?.variants.find((variant) => variant.id === variantId)?.body ?? null;
  }

  it("еженедельная практика своя у каждого типа; без подходящего варианта её нет", async () => {
    await savePractice(manager, {
      title: "Прогулка без телефона",
      frequency: "weekly",
      position: 1,
      variants: [
        { body: "Вопрос Целителю", typeIds: [HEALER] },
        { body: "Вопрос Идеалисту", typeIds: [IDEALIST] },
      ],
    });
    const walk = (await getMyProgram(anna, day(1))).weekly[0];
    expect(await shownBody("Прогулка без телефона", walk.variantId)).toBe("Вопрос Целителю");

    const boris = await createPerson("Борис");
    expect((await getMyProgram(boris, day(1))).weekly).toEqual([]);
  });

  it("неделя на вариант – следующий по порядку, потом по кругу", async () => {
    await savePractice(manager, {
      title: "Прогулка без телефона",
      frequency: "weekly",
      position: 1,
      spanWeeks: 1,
      variants: [
        { body: "Вопрос 1", typeIds: [HEALER] },
        { body: "Вопрос для Идеалиста", typeIds: [IDEALIST] },
        { body: "Вопрос 2", typeIds: [HEALER] },
      ],
    });
    const bodies = [];
    for (const programDay of [1, 8, 15]) {
      await visitThrough(anna, programDay);
      bodies.push(await shownBody("Прогулка без телефона", (await getMyProgram(anna, day(programDay))).weekly[0].variantId));
    }
    expect(bodies).toEqual(["Вопрос 1", "Вопрос 2", "Вопрос 1"]);
  });

  it("медитация на качество силы и медитация на слабую стихию чередуются, вместе их нет", async () => {
    await savePractice(manager, {
      title: "Медитация на качество силы",
      frequency: "weekly",
      position: 1,
      alternation: "first",
      variants: [
        { body: "Медитация 1", typeIds: [HEALER], spanWeeks: 3 },
        { body: "Медитация 2", typeIds: [HEALER], spanWeeks: 2 },
      ],
    });
    await savePractice(manager, {
      title: "Медитация на слабую стихию",
      frequency: "weekly",
      position: 2,
      opensOnDay: 8,
      alternation: "second",
      spanWeeks: 2,
    });
    await savePractice(manager, { title: "Полный цикл зарядки", frequency: "weekly", position: 3 });
    expect((await getMyProgram(anna, day(1))).weekly[0].meditationWeeks).toBe(3);
    const weeks = [];
    for (const programDay of [1, 8, 15, 22, 29, 36, 64]) {
      await visitThrough(anna, programDay);
      const { weekly } = await getMyProgram(anna, day(programDay));
      weeks.push(
        await Promise.all(weekly.map(async (item) => (await shownBody(item.title, item.variantId)) ?? item.title)),
      );
    }
    // 3 недели медитация 1, 2 недели слабая стихия, 2 недели медитация 2, снова слабая стихия, потом медитация 1.
    expect(weeks).toEqual([
      ["Медитация 1", "Полный цикл зарядки"],
      ["Медитация 1", "Полный цикл зарядки"],
      ["Медитация 1", "Полный цикл зарядки"],
      ["Медитация на слабую стихию", "Полный цикл зарядки"],
      ["Медитация на слабую стихию", "Полный цикл зарядки"],
      ["Медитация 2", "Полный цикл зарядки"],
      ["Медитация 1", "Полный цикл зарядки"],
    ]);
  });

  it("практику, которая ещё не открылась, отметить нельзя", async () => {
    await savePractice(manager, { title: "Медитация на качество силы", frequency: "weekly", position: 1, opensOnDay: 30 });
    await getMyProgram(anna, day(1));
    const [meditation] = await listPracticesForStaff(manager);
    await expect(setPracticeDone(anna, meditation.id, true, day(1))).rejects.toThrow("не найдена");
  });

  it("на слабую стихию – вариант слабой стихии человека; без даты рождения практики нет", async () => {
    await savePractice(manager, {
      title: "Осознание на слабую стихию",
      frequency: "awareness",
      position: 2,
      variants: [
        { body: "Про Металл", weakElement: "metal" },
        { body: "Про Дерево", weakElement: "wood" },
      ],
    });
    expect((await getMyProgram(anna, day(1))).awareness).toEqual([]);

    // 15.03.1988: слабые – Металл (1 цифра) и Огонь (0). Первым по кругу от Земли идёт Металл.
    await saveMyBirthDate(anna, "1988-03-15");
    const [awareness] = (await getMyProgram(anna, day(1))).awareness;
    expect(titles([awareness])).toEqual(["Осознание на слабую стихию"]);
    expect(awareness.weakElement).toBe("metal");
    expect(await shownBody("Осознание на слабую стихию", awareness.variantId)).toBe("Про Металл");
    await visitThrough(anna, 15);
    const later = (await getMyProgram(anna, day(15))).awareness[0];
    expect(await shownBody("Осознание на слабую стихию", later.variantId)).toBe("Про Металл");
  });

  it("с 3-й недели на экране два осознания: по книге и на слабую стихию", async () => {
    await savePractice(manager, {
      title: "Осознание по книге «2 жизни»",
      frequency: "awareness",
      position: 1,
      variants: [{ body: "Про две жизни", typeIds: [HEALER] }],
    });
    await savePractice(manager, {
      title: "Осознание на слабую стихию",
      frequency: "awareness",
      position: 2,
      opensOnDay: 15,
      variants: [{ body: "Про Металл", weakElement: "metal" }],
    });
    await saveMyBirthDate(anna, "1988-03-15");
    const shown = [];
    for (const programDay of [1, 8, 15, 22]) {
      await visitThrough(anna, programDay);
      const { awareness } = await getMyProgram(anna, day(programDay));
      shown.push(await Promise.all(awareness.map((item) => shownBody(item.title, item.variantId))));
    }
    expect(shown).toEqual([["Про две жизни"], ["Про две жизни"], ["Про две жизни", "Про Металл"], ["Про две жизни", "Про Металл"]]);
  });

  it("несколько слабых – каждая стихия держится свои недели", async () => {
    await savePractice(manager, {
      title: "Медитация на слабую стихию",
      frequency: "weekly",
      position: 1,
      opensOnDay: 8,
      spanWeeks: 2,
      variants: [
        { body: "Металл", weakElement: "metal" },
        { body: "Огонь", weakElement: "fire" },
        { body: "Дерево", weakElement: "wood" },
      ],
    });
    // 15.03.1988: слабые Металл и Огонь. По 2 недели на каждую, практика с 8-го дня.
    await saveMyBirthDate(anna, "1988-03-15");
    await getMyProgram(anna, day(1)); // программа начинается в день первого открытия
    const shown = [];
    for (const programDay of [8, 15, 22, 29, 36]) {
      await visitThrough(anna, programDay);
      const [meditation] = (await getMyProgram(anna, day(programDay))).weekly;
      shown.push(meditation ? await shownBody(meditation.title, meditation.variantId) : "–");
    }
    expect(shown).toEqual(["Металл", "Металл", "Огонь", "Огонь", "Металл"]);
  });

  it("первый месяц: медитация на качество с 8-го дня, осознание на слабую стихию с 15-го, медитация на слабую – когда закончилась медитация на качество", async () => {
    await savePractice(manager, {
      title: "Медитация на качество силы",
      frequency: "weekly",
      position: 1,
      opensOnDay: 8,
      alternation: "first",
      variants: [
        { body: "Качество", typeIds: [HEALER], spanWeeks: 3 },
        { body: "Качество Идеалиста", typeIds: [IDEALIST], spanWeeks: 1 },
      ],
    });
    await savePractice(manager, {
      title: "Медитация на слабую стихию",
      frequency: "weekly",
      position: 2,
      opensOnDay: 8,
      alternation: "second",
      variants: [{ body: "Медитация Металл", weakElement: "metal" }],
    });
    await savePractice(manager, {
      title: "Осознание по книге «2 жизни»",
      frequency: "awareness",
      position: 1,
      variants: [{ body: "Про две жизни", typeIds: [HEALER] }],
    });
    await savePractice(manager, {
      title: "Осознание на слабую стихию",
      frequency: "awareness",
      position: 2,
      opensOnDay: 15,
      variants: [{ body: "Осознание Металл", weakElement: "metal" }],
    });
    await saveMyBirthDate(anna, "1988-03-15");
    const shown = [];
    for (const programDay of [1, 8, 15, 22, 28, 29]) {
      await visitThrough(anna, programDay);
      const { weekly, awareness } = await getMyProgram(anna, day(programDay));
      const meditation = weekly.find((item) => item.title.startsWith("Медитация"));
      shown.push([
        meditation ? await shownBody(meditation.title, meditation.variantId) : "–",
        (await Promise.all(awareness.map((item) => shownBody(item.title, item.variantId)))).join(", "),
      ]);
    }
    expect(shown).toEqual([
      ["–", "Про две жизни"],
      ["Качество", "Про две жизни"],
      ["Качество", "Про две жизни, Осознание Металл"],
      ["Качество", "Про две жизни, Осознание Металл"],
      ["Качество", "Про две жизни, Осознание Металл"],
      ["Медитация Металл", "Про две жизни, Осознание Металл"],
    ]);

    // У Идеалиста медитация на качество одна неделя – со следующей недели уже медитация на слабую стихию.
    const vera = await createPerson("Вера");
    await saveMyTypeTest(vera, { group1: "В", group2: "2" });
    await saveMyBirthDate(vera, "1988-03-15");
    const veraWeeks = [];
    for (const programDay of [1, 8, 15]) {
      await visitThrough(vera, programDay);
      const meditation = (await getMyProgram(vera, day(programDay))).weekly.find((item) => item.title.startsWith("Медитация"));
      veraWeeks.push(meditation ? await shownBody(meditation.title, meditation.variantId) : "–");
    }
    expect(veraWeeks).toEqual(["–", "Качество Идеалиста", "Медитация Металл"]);
  });

  it("вариант на стихию года – по текущей стихии, у всех типов один", async () => {
    await savePractice(manager, {
      title: "Полный цикл зарядки",
      frequency: "weekly",
      position: 1,
      variants: [
        { body: "Зарядка Огня", seasonElement: "fire" },
        { body: "Зарядка Воды", seasonElement: "water" },
      ],
    });
    // 25 декабря – зима, Вода.
    const [charge] = (await getMyProgram(anna, day(1))).weekly;
    expect(await shownBody("Полный цикл зарядки", charge.variantId)).toBe("Зарядка Воды");
  });

  it("варианты сохраняются целиком: при новом сохранении прежние заменяются", async () => {
    const saved = await savePractice(manager, {
      title: "Осознание по книге «2 жизни»",
      frequency: "awareness",
      position: 1,
      variants: [{ body: "Старый", typeIds: [HEALER, "x"] }],
    });
    await savePractice(manager, {
      id: saved.id,
      title: "Осознание по книге «2 жизни»",
      frequency: "awareness",
      position: 1,
      spanWeeks: 4,
      variants: [{ body: "Новый", typeIds: [IDEALIST], spanWeeks: 3 }],
    });
    const [item] = await listPracticesForStaff(manager);
    expect(item.spanWeeks).toBe(4);
    expect(item.variants.map((variant) => [variant.body, variant.typeIds, variant.spanWeeks])).toEqual([
      ["Новый", [IDEALIST], 3],
    ]);
  });
});

describe("Навигатор дня", () => {
  it("пропуски не сдвигают календарь, практика зависит от посещений", async () => {
    await addMessage("Сурия", 1);
    await addMessage("Эль Морья", 2);
    expect(await getMyProgram(anna, day(1))).toMatchObject({ programDay: 1, navigator: { cycleDay: 5 } });
    expect(await getMyProgram(anna, day(3))).toMatchObject({ programDay: 2, navigator: { cycleDay: 7, kind: "full" } });
    const seen = await getMyNavigator(anna, day(3));
    expect(await markNavigatorRead(anna, day(4), seen!)).toMatchObject({ marked: false });
    expect(await getMyProgram(anna, day(4))).toMatchObject({
      programDay: 3, navigator: { cycleDay: 1, masterName: "Эль Морья", read: false },
    });
    await Promise.all([markNavigatorRead(anna, day(4)), markNavigatorRead(anna, day(4))]);
    expect(await getMyNavigator(anna, day(4))).toMatchObject({ cycleDay: 1, read: true });
    expect(await getMyNavigator(anna, day(12))).toMatchObject({ cycleDay: 2, masterName: "Сурия" });
  });

  it("при переходе на учёт визитов сохраняет дни практик независимо от чтений", async () => {
    await addMessage("Сурия", 1);
    await db.insert(programStart).values({ userId: anna, startedOn: "2026-12-25", trackingFrom: "2026-12-27" });
    await db.insert(navigatorRead).values({ userId: anna, day: "2026-12-25" });
    expect(await getMyProgram(anna, day(10))).toMatchObject({ programDay: 3, navigator: { cycleDay: 7 } });
    expect(await getMyProgram(anna, day(12))).toMatchObject({ programDay: 4, navigator: { cycleDay: 2 } });
  });

  const mondayDay = (n: number) => day(n + 3);

  it("первый день – первая часть первого послания для типа человека", async () => {
    await addMessage("Сурия", 1);
    await getMyProgram(anna, mondayDay(1));
    const navigator = await getMyNavigator(anna, mondayDay(1));
    expect(navigator).toMatchObject({ masterName: "Сурия", cycleDay: 1, task: "Сурия: задание 1", newTask: false });
    expect(navigator?.parts.map((item) => item.title)).toEqual(["Заголовок 1"]);
  });

  it("второй день – тот же текст и новое задание, третий – вторая часть", async () => {
    await addMessage("Сурия", 1);
    await getMyProgram(anna, mondayDay(1));
    await markNavigatorRead(anna, mondayDay(1));
    expect(await getMyNavigator(anna, mondayDay(2))).toMatchObject({ newTask: true, task: "Сурия: задание 2" });
    await markNavigatorRead(anna, mondayDay(2));
    const third = await getMyNavigator(anna, mondayDay(3));
    expect(third).toMatchObject({ title: "Заголовок 2", task: "задание 3", newTask: false });
    // Своего задания 4-го дня нет – повторяется задание 3-го.
    await markNavigatorRead(anna, mondayDay(3));
    expect(await getMyNavigator(anna, mondayDay(4))).toMatchObject({ task: "задание 3", newTask: false });
    await markNavigatorRead(anna, mondayDay(4));
    expect(await getMyNavigator(anna, mondayDay(5))).toMatchObject({ title: "Заголовок 3", task: "задание 5" });
  });

  it("седьмой день – послание полностью с названием, автором и датой, восьмой – следующее послание", async () => {
    await addMessage("Сурия", 1);
    await addMessage("Эль Морья", 2);
    await getMyProgram(anna, mondayDay(1));
    for (let n = 1; n <= 6; n++) await markNavigatorRead(anna, mondayDay(n));
    const seventh = await getMyNavigator(anna, mondayDay(7));
    expect(seventh).toMatchObject({
      kind: "full",
      title: "Послание Сурия",
      masterName: "Сурия",
      givenOn: "2006-07-04",
      intro: "Вступление",
      closing: "Завершение",
      task: "Задание 7-го дня",
    });
    expect(seventh?.parts).toHaveLength(3);
    await markNavigatorRead(anna, mondayDay(7));
    expect((await getMyNavigator(anna, mondayDay(8)))?.masterName).toBe("Эль Морья");
  });

  it("когда послания закончились – снова с первого", async () => {
    await addMessage("Сурия", 1);
    await addMessage("Эль Морья", 2);
    await getMyProgram(anna, mondayDay(1));
    for (let n = 1; n <= 14; n++) await markNavigatorRead(anna, mondayDay(n));
    expect((await getMyNavigator(anna, mondayDay(15)))?.masterName).toBe("Сурия");
  });

  it("послание для другого типа не показывается; одно послание может быть у нескольких типов", async () => {
    await addMessage("Только для Идеалиста", 1, [IDEALIST]);
    await getMyProgram(anna, day(1));
    expect(await getMyNavigator(anna, day(1))).toBeNull();
    await addMessage("Общее", 2, [HEALER, IDEALIST]);
    expect((await getMyNavigator(anna, day(1)))?.masterName).toBe("Общее");
  });

  it("без пройденного теста навигатора нет", async () => {
    await addMessage("Сурия", 1);
    const boris = await createPerson("Борис");
    expect((await getMyProgram(boris, day(1))).navigator).toBeNull();
  });

  it("«Прочитано» запоминается и заполняет букву дня", async () => {
    await addMessage("Сурия", 1);
    await getMyProgram(anna, day(1));
    await markNavigatorRead(anna, day(1));
    const program = await getMyProgram(anna, day(1));
    expect(program.navigator?.read).toBe(true);
    expect((await getMyProgram(anna, day(2))).navigator?.read).toBe(false);
    expect(program.week.find((item) => item.day === "2026-12-25")?.done).toBe(true);
  });
});

describe("Заметки для себя", () => {
  it("заметка сохраняется на сегодня, пустая – удаляется", async () => {
    const thinking = await savePractice(manager, { title: "Мышление по навигатору", frequency: "daily", daypart: "evening", position: 2 });
    await saveMyNote(anna, thinking.id, "  Семь раз поблагодарила  ", day(1));
    expect(await getMyNote(anna, thinking.id, day(1))).toEqual({ text: "Семь раз поблагодарила" });
    expect(await getMyNote(anna, thinking.id, day(2))).toEqual({ text: "" });
    await saveMyNote(anna, thinking.id, "", day(1));
    expect(await getMyNote(anna, thinking.id, day(1))).toEqual({ text: "" });
  });

  it("журнал показывает заметки от новых к старым", async () => {
    const thinking = await savePractice(manager, { title: "Мышление по навигатору", frequency: "daily", daypart: "evening", position: 2 });
    await saveMyNote(anna, thinking.id, "Старая", day(1));
    await saveMyNote(anna, thinking.id, "Новая", day(2));
    expect(await listMyJournal(anna)).toEqual([
      { day: "2026-12-26", text: "Новая" },
      { day: "2026-12-25", text: "Старая" },
    ]);
  });
});

describe("Видео библиотеки", () => {
  it("контент-менеджер сохраняет приветственное видео и видео по стихии, остальные пустые", async () => {
    await saveProgramVideo(manager, { slot: "welcome", videoUrl: "https://youtu.be/abc", body: "Как устроена программа" });
    await saveProgramVideo(manager, { slot: "earth", videoUrl: "https://www.youtube.com/watch?v=x", body: "" });
    const videos = await listProgramVideosForStaff(manager);
    expect(videos.map((video) => video.slot)).toEqual(["welcome", "water", "wood", "fire", "earth", "metal"]);
    expect(videos[0]).toEqual({ slot: "welcome", videoUrl: "https://youtu.be/abc", body: "Как устроена программа" });
    expect(videos[1].videoUrl).toBeNull();
  });

  it("видео – только ссылка на YouTube", async () => {
    await expect(saveProgramVideo(manager, { slot: "welcome", videoUrl: "https://vimeo.com/1" })).rejects.toThrow("YouTube");
  });
});

it("готовит неделю без фиктивных посещений и выбирает послание по дате без чтений", async () => {
  await addMessage("Сурия", 1);
  await savePractice(manager, { title: "Третья", body: "Текст", frequency: "daily", daypart: "morning", opensOnDay: 3 });
  await getMyProgram(anna, day(1));
  const pack = await offlineWeek(anna, day(10), day(1));
  expect(pack.days).toHaveLength(8);
  expect(await visitDays(anna, "2027-01-01")).toEqual(["2026-12-25"]);
  expect(await db.select().from(navigatorRead)).toHaveLength(0);
  const skipped = programFromWeek(pack, "2026-12-27", [], []);
  expect(skipped?.programDay).toBe(2);
  expect(skipped?.morning).toHaveLength(0);
  expect(skipped?.navigator?.cycleDay).toBe(7);
  const resumed = programFromWeek(pack, "2026-12-27", ["2026-12-26"], ["2026-12-25"]);
  expect(resumed?.programDay).toBe(3);
  expect(resumed?.morning[0].title).toBe("Третья");
  expect(resumed?.navigator?.cycleDay).toBe(7);
  expect(programFromWeek(pack, "2027-01-02", [], [])).toBeUndefined();
  await markNavigatorRead(anna, day(1));
  const short = await offlineWeek(anna, day(2), day(1));
  expect(short.days).toHaveLength(2);
  expect(programFromWeek(short, "2026-12-26", [], [])?.navigator?.cycleDay).toBe(6);
});

it("показывает те же части, задания и следующее послание все восемь дней без сети", async () => {
  await addMessage("Первый", 1);
  await addMessage("Второй", 2);
  await getMyProgram(anna, day(1));
  const pack = await offlineWeek(anna, day(10), day(1));
  const reads: string[] = [];
  for (const [index, { date }] of pack.days.entries()) {
    const saved = programFromWeek(pack, date, reads, reads);
    const online = await getMyProgram(anna, day(index + 1));
    expect(saved?.navigator).toEqual(online.navigator);
    expect(saved?.navigator?.cycleDay).toBe((index + 4) % 7 + 1);
    expect(saved?.navigator?.parts).toHaveLength(index === 2 ? 3 : 1);
    expect(saved?.navigator?.masterName).toBe(index >= 3 ? "Второй" : "Первый");
    await markNavigatorRead(anna, day(index + 1));
    reads.push(date);
    expect(programFromWeek(pack, date, reads, reads)?.navigator?.read).toBe(true);
  }
  expect(reads).toHaveLength(8);
});

it("после перехода 14 декабря и пропусков без нажатий календарь совпадает в сети и без неё", async () => {
  await addMessage("Первый", 1);
  await addMessage("Второй", 2);
  await db.insert(programStart).values({ userId: anna, startedOn: "2026-12-08", trackingFrom: "2026-12-14" });
  const pack = await offlineWeek(anna, day(1), new Date("2026-12-14T12:00:00+03:00"));
  expect(pack.base.navigator?.cycleDay).toBe(7);
  for (const [date, cycleDay] of [["2026-12-15", 2], ["2026-12-17", 4], ["2026-12-20", 7]] as const) {
    const saved = programFromWeek(pack, date, [], []);
    expect(saved?.navigator).toMatchObject({ masterName: "Второй", cycleDay, read: false });
    expect(saved?.navigator).toEqual(await getMyNavigator(anna, new Date(date + "T12:00:00+03:00")));
  }
  const old = { ...pack, calendarVersion: undefined };
  expect(programFromWeek(old, "2026-12-17", [], [])).toBeUndefined();
});
