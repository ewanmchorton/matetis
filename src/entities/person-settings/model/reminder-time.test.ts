import { describe, expect, it } from "vitest";

import { IN_APP_MS, isInTheApp, countsAsMorningActivity, reminderDueNow, nextReminderDelay } from "./reminder-time";

describe("Когда приходит напоминание о практике", () => {
  it("после запуска в 05:58:37 проверяет расписание в 06:00, затем в 06:05", () => {
    expect(nextReminderDelay(Date.parse("2026-12-25T05:58:37+03:00"))).toBe(83_000);
    expect(nextReminderDelay(Date.parse("2026-12-25T06:00:00+03:00"))).toBe(300_000);
  });

  it("только в назначенный час, прошедший час не досылается", () => {
    expect(reminderDueNow(8, 9)).toBe(false);
    expect(reminderDueNow(9, 9)).toBe(true);
    expect(reminderDueNow(12, 9)).toBe(false);
    expect(reminderDueNow(20, 20)).toBe(true);
    expect(reminderDueNow(21, 20)).toBe(false);
    expect(reminderDueNow(0, 0)).toBe(true);
    expect(reminderDueNow(8, 0)).toBe(false);
  });

  it("в приложении – если заход был только что", () => {
    const now = new Date("2026-12-25T06:00:00Z");
    expect(isInTheApp(null, now)).toBe(false);
    expect(isInTheApp(new Date(now.getTime() - 60_000), now)).toBe(true);
    expect(isInTheApp(new Date(now.getTime() - IN_APP_MS), now)).toBe(false);
  });

  it("утренний заход относится к этому дню, вчерашний – нет", () => {
    const morning = new Date("2026-12-25T05:30:00Z");
    const yesterday = new Date("2026-12-24T06:00:00Z");
    expect(countsAsMorningActivity(morning, new Date("2026-12-25T06:00:00Z"), "Europe/Minsk")).toBe(true);
    expect(countsAsMorningActivity(yesterday, new Date("2026-12-25T06:00:00Z"), "Europe/Minsk")).toBe(false);
    expect(countsAsMorningActivity(null, new Date("2026-12-25T06:00:00Z"), "Europe/Minsk")).toBe(false);
  });
});
