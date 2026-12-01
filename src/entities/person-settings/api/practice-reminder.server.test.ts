import { beforeEach, describe, expect, it, vi } from "vitest";

import { extendAccess } from "@/entities/access/server";
import { updateMySettings } from "@/entities/person-settings/server";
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
const morning = new Date("2026-12-25T05:00:00Z");
/** 25 декабря 2026, 20:00 по Минску. */
const evening = new Date("2026-12-25T17:00:00Z");
/** Середина дня, не 8 и не 20. */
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
  it("утром в 8:00 приходит один раз, днём и повторно в тот же час – нет", async () => {
    expect(await sendPracticeReminders(noon)).toBe(0);
    expect(await sendPracticeReminders(morning)).toBe(1);
    expect(sent.messages).toEqual([{ endpoint: "https://push.example/anna", body: "Практика дня ждёт вас." }]);
    expect(await sendPracticeReminders(new Date("2026-12-25T05:20:00Z"))).toBe(0);
    expect(sent.messages).toHaveLength(1);
  });

  it("вечером приходит только если человек включил вечернее напоминание", async () => {
    expect(await sendPracticeReminders(evening)).toBe(0);
    await updateMySettings(anna, { eveningReminder: true });
    expect(await sendPracticeReminders(evening)).toBe(1);
    expect(sent.messages[0].body).toBe("Время размышления или медитации.");
  });

  it("выключенное утро не приходит, подписка админки не получает напоминание", async () => {
    await updateMySettings(anna, { morningReminder: false });
    await savePushSubscription(
      anna,
      { endpoint: "https://push.example/admin-app", keys: { p256dh: "key", auth: "secret" } },
      "admin",
    );
    expect(await sendPracticeReminders(morning)).toBe(0);
    expect(sent.messages).toEqual([]);
  });
});
