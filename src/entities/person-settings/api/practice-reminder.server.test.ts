import { beforeEach, describe, expect, it, vi } from "vitest";

import { extendAccess } from "@/entities/access/server";
import { rememberAppOpen, updateMySettings } from "@/entities/person-settings/server";
import { db, practice, practiceMark } from "@/shared/db";
import { savePushSubscription } from "@/shared/push/subscriptions.server";

import { clearDatabase, createPerson } from "../../../../tests/people";
import { addReminder, updateReminder, deleteReminder, listReminders } from "./reminder-texts.server";
import { sendPracticeReminders } from "./practice-reminder.server";

const sent = vi.hoisted(() => ({ failed: false, messages: [] as { endpoint: string; title: string; body: string }[] }));
vi.mock("@/shared/push/send-push", () => ({
  sendPush: async (target: { endpoint: string }, message: { title: string; body: string }) => {
    sent.messages.push({ endpoint: target.endpoint, title: message.title, body: message.body });
    return sent.failed ? "failed" : "sent";
  },
}));

/** 25 декабря 2026, 8:00 по Минску. */
const at8 = new Date("2026-12-25T05:00:00Z");
/** 9:00 по Минску – нижняя граница промежутка по умолчанию (с 9 до 21). */
const at9 = new Date("2026-12-25T06:00:00Z");
/** 20:00 по Минску. */
const at20 = new Date("2026-12-25T17:00:00Z");
/** Середина дня: не 8, не 9 и не 20. */
const noon = new Date("2026-12-25T09:00:00Z");

let admin: string;
let anna: string;

beforeEach(async () => {
  await clearDatabase();
  sent.messages = [];
  sent.failed = false;
  admin = await createPerson("Татьяна Валерьевна", "admin");
  anna = await createPerson("Анна", "user", "anna@example.ru");
  await extendAccess(admin, "anna@example.ru", { months: 1 }, new Date("2026-12-20T00:00:00Z"));
  await savePushSubscription(anna, { endpoint: "https://push.example/anna", keys: { p256dh: "key", auth: "secret" } });
});

describe("Напоминания о практиках", () => {
  it("по умолчанию утро приходит с началом интервала в 9:00", async () => {
    expect(await sendPracticeReminders(at8)).toBe(0);
    expect(await sendPracticeReminders(at9)).toBe(1);
    expect(sent.messages).toEqual([{ endpoint: "https://push.example/anna", title: "Утренние практики", body: "Начните день с внутренней настройки." }]);
    expect(await sendPracticeReminders(new Date("2026-12-25T06:20:00Z"))).toBe(0);
    expect(sent.messages).toHaveLength(1);
  });

  it("если 9:00 уже прошли, утро днём и вечером не приходит", async () => {
    expect(await sendPracticeReminders(noon)).toBe(0);
    expect(await sendPracticeReminders(at20)).toBe(0);
    expect(sent.messages).toEqual([]);
  });

  it("утро не приходит, если человек в этот день уже сам открыл приложение", async () => {
    await rememberAppOpen(anna, new Date("2026-12-25T05:30:00Z"));
    expect(await sendPracticeReminders(at9)).toBe(0);
    expect(sent.messages).toEqual([]);
  });

  it.each([
    ["2026-12-24T23:59:59Z", 1], // 02:59:59 по Минску
    ["2026-12-25T00:00:00Z", 0], // 03:00:00 по Минску
  ] as const)("учитывает время отметки практики %s", async (stamp, expected) => {
    const [row] = await db
      .insert(practice)
      .values({ title: "Улыбка", frequency: "daily", daypart: "morning", position: 1 })
      .returning({ id: practice.id });
    await db.insert(practiceMark).values({ userId: anna, practiceId: row.id, day: "2026-12-25", createdAt: new Date(stamp) });
    await rememberAppOpen(anna, new Date("2026-12-24T21:51:00Z"));
    expect(await sendPracticeReminders(at9)).toBe(expected);
  });

  it("пока человек в приложении, вечернее напоминание не приходит и уходит, когда он вышел", async () => {
    await updateMySettings(anna, { eveningReminder: true });
    await rememberAppOpen(anna, new Date("2026-12-25T16:58:00Z"));
    expect(await sendPracticeReminders(at20)).toBe(0);
    expect(await sendPracticeReminders(new Date("2026-12-25T17:10:00Z"))).toBe(1);
    expect(sent.messages.map((message) => message.body)).toEqual(["Время для размышления."]);
  });

  it.each([6, 7, 8])("отправляет утро один раз в выбранные %i:00 и сохраняет вечер в 20:00", async (hour) => {
    await updateMySettings(anna, { phraseFromHour: hour, phraseToHour: 22, eveningReminder: true });
    const start = new Date(Date.UTC(2026, 11, 25, hour - 3));
    expect(await sendPracticeReminders(new Date(start.getTime() - 1000))).toBe(0);
    expect(await sendPracticeReminders(start)).toBe(1);
    expect(await sendPracticeReminders(new Date(start.getTime() + 300_000))).toBe(0);
    expect(await sendPracticeReminders(at8)).toBe(0);
    expect(await sendPracticeReminders(at20)).toBe(1);
    expect(sent.messages.map((message) => message.body)).toEqual([
      "Начните день с внутренней настройки.",
      "Время для размышления.",
    ]);
  });

  it("учитывает часовой пояс и сохранённый час «с» даже при выключенной фразе дня", async () => {
    await updateMySettings(anna, { phraseFromHour: 6, phraseNotifications: false, timeZone: "Asia/Yekaterinburg" });
    expect(await sendPracticeReminders(new Date("2026-12-25T01:00:00Z"))).toBe(1);
    expect(sent.messages[0].title).toBe("Утренние практики");
  });

  it("при коротком интервале утро в час «с», вечер в час «до»", async () => {
    await updateMySettings(anna, { phraseFromHour: 10, phraseToHour: 15, eveningReminder: true });
    expect(await sendPracticeReminders(at8)).toBe(0);
    expect(await sendPracticeReminders(at20)).toBe(0);
    // 10:00 и 15:00 по Минску.
    expect(await sendPracticeReminders(new Date("2026-12-25T07:00:00Z"))).toBe(1);
    expect(await sendPracticeReminders(new Date("2026-12-25T12:00:00Z"))).toBe(1);
    expect(sent.messages.map((message) => message.body)).toEqual([
      "Начните день с внутренней настройки.",
      "Время для размышления.",
    ]);
  });

  it("вечером приходит только если человек включил вечернее напоминание", async () => {
    expect(await sendPracticeReminders(at20)).toBe(0);
    await updateMySettings(anna, { eveningReminder: true });
    expect(await sendPracticeReminders(at20)).toBe(1);
    expect(sent.messages[0]).toMatchObject({ title: "Вечерние практики", body: "Время для размышления." });
  });

  it("выключенное утро не приходит, подписка админки не получает напоминание", async () => {
    await updateMySettings(anna, { morningReminder: false });
    await savePushSubscription(
      anna,
      { endpoint: "https://push.example/admin-app", keys: { p256dh: "key", auth: "secret" } },
      "admin",
    );
    expect(await sendPracticeReminders(at9)).toBe(0);
    expect(sent.messages).toEqual([]);
  });
});

describe("Тексты уведомлений", () => {
  it("контент-менеджер управляет своим списком, пользователь не имеет доступа", async () => {
    const manager = await createPerson("Мария", "content_manager");
    const { id } = await addReminder(manager, "morning", { text: "  Начнём  " });
    expect(await listReminders(admin, "morning")).toEqual([{ id, text: "Начнём" }]);
    await expect(listReminders(anna, "morning")).rejects.toThrow("сотрудникам");
    await expect(addReminder(anna, "evening", { text: "Вечер" })).rejects.toThrow("сотрудникам");
    await expect(updateReminder(anna, "morning", { id, text: "Утро" })).rejects.toThrow("сотрудникам");
    await expect(deleteReminder(anna, "morning", id)).rejects.toThrow("сотрудникам");
    await expect(deleteReminder(manager, "evening", id)).rejects.toThrow("не найден");
    await expect(addReminder(manager, "night", { text: "Ночь" })).rejects.toThrow("утро");
    await expect(addReminder(manager, "morning", { text: "   " })).rejects.toThrow("Напишите");
    await expect(addReminder(manager, "morning", { text: "а".repeat(301) })).rejects.toThrow("300");
    await expect(addReminder(manager, "morning", { text: "Начнём" })).rejects.toThrow("уже есть");
    await updateReminder(manager, "morning", { id, text: "Доброе утро" });
    await addReminder(manager, "evening", { text: "Спокойной ночи" });
    await updateMySettings(anna, { eveningReminder: true });
    await sendPracticeReminders(at9);
    await sendPracticeReminders(at20);
    expect(sent.messages.map((m) => m.body)).toEqual(["Доброе утро", "Спокойной ночи"]);
    await deleteReminder(manager, "morning", id);
    expect(await sendPracticeReminders(at9)).toBe(0);
    expect(await listReminders(manager, "morning")).toEqual([]);
    await sendPracticeReminders(new Date("2026-12-26T06:00:00Z"));
    expect(sent.messages[2].body).toBe("Начните день с внутренней настройки.");
  });

  it("выбирает без повторов для каждого человека и меняет текст на границе кругов", async () => {
    for (const text of ["А", "Б", "В"]) await addReminder(admin, "morning", { text });
    for (let day = 0; day < 7; day++) {
      if (day === 1) {
        await savePushSubscription(admin, { endpoint: "https://push.example/admin", keys: { p256dh: "key", auth: "secret" } });
      }
      await sendPracticeReminders(new Date(at9.getTime() + day * 86400000));
    }
    for (const name of ["anna", "admin"]) {
      const bodies = sent.messages.filter((m) => m.endpoint === "https://push.example/" + name).map((m) => m.body);
      expect(bodies.slice(0, 3).sort()).toEqual(["А", "Б", "В"]);
      expect(bodies.slice(3, 6).sort()).toEqual(["А", "Б", "В"]);
      expect(bodies[3]).not.toBe(bodies[2]);
    }
  });

  it("ошибка службы уведомлений не расходует текст и не блокирует повторную попытку", async () => {
    await addReminder(admin, "morning", { text: "Первый" });
    sent.failed = true;
    expect(await sendPracticeReminders(at9)).toBe(0);
    sent.failed = false;
    expect(await sendPracticeReminders(at9)).toBe(1);
    await addReminder(admin, "morning", { text: "Второй" });
    expect(await sendPracticeReminders(new Date("2026-12-26T06:00:00Z"))).toBe(1);
    expect(sent.messages.map((m) => m.body)).toEqual(["Первый", "Первый", "Второй"]);
  });
});
