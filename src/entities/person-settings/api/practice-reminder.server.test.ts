import { beforeEach, describe, expect, it, vi } from "vitest";

import { extendAccess } from "@/entities/access/server";
import { rememberAppOpen, updateMySettings } from "@/entities/person-settings/server";
import { db, practice, practiceMark } from "@/shared/db";
import { savePushSubscription } from "@/shared/push/subscriptions.server";

import { clearDatabase, createPerson } from "../../../../tests/people";
import { sendPracticeReminders } from "./practice-reminder.server";

const sent = vi.hoisted(() => ({ messages: [] as { endpoint: string; body: string }[] }));
vi.mock("@/shared/push/send-push", () => ({
  sendPush: async (target: { endpoint: string }, message: { body: string }) => {
    sent.messages.push({ endpoint: target.endpoint, body: message.body });
    return "sent";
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
  admin = await createPerson("Татьяна Валерьевна", "admin");
  anna = await createPerson("Анна", "user", "anna@example.ru");
  await extendAccess(admin, "anna@example.ru", { months: 1 }, new Date("2026-12-20T00:00:00Z"));
  await savePushSubscription(anna, { endpoint: "https://push.example/anna", keys: { p256dh: "key", auth: "secret" } });
});

describe("Напоминания о практиках", () => {
  it("по умолчанию утро приходит в 9:00, а не в 8:00: восьмой час вне промежутка с 9 до 21", async () => {
    expect(await sendPracticeReminders(at8)).toBe(0);
    expect(await sendPracticeReminders(at9)).toBe(1);
    expect(sent.messages).toEqual([{ endpoint: "https://push.example/anna", body: "Начните день с внутренней настройки." }]);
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

  it("если 8:00 и 20:00 входят в промежуток, напоминания остаются на этих часах", async () => {
    await updateMySettings(anna, { phraseFromHour: 7, phraseToHour: 22, eveningReminder: true });
    expect(await sendPracticeReminders(at8)).toBe(1);
    expect(await sendPracticeReminders(at20)).toBe(1);
    expect(sent.messages.map((message) => message.body)).toEqual([
      "Начните день с внутренней настройки.",
      "Время для размышления.",
    ]);
  });

  it("промежуток мимо 8 и 20: утро в час «с», вечер в час «до»", async () => {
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
    expect(sent.messages[0].body).toBe("Время для размышления.");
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
