import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { request } from "@/shared/api/request";
import { clearMemberSnapshots, openMemberSnapshots } from "@/shared/lib/member-snapshots";
import { dailyCompanion, rememberCompanion } from "./daily-companion";

vi.mock("@/shared/api/request", () => ({ request: vi.fn() }));
const day = { userId: "qa", today: "2026-12-15", season: { elementId: "water" } } as const;

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("document", { cookie: "" });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  openMemberSnapshots(day.userId);
  vi.mocked(request).mockReset().mockResolvedValue({ screen: null });
});
afterEach(() => vi.unstubAllGlobals());

it("не проверяет спутника заново после возврата, но проверяет в новый день и новую стихию", async () => {
  await dailyCompanion(day);
  await dailyCompanion(day);
  expect(request).toHaveBeenCalledTimes(1);
  const tomorrow = { ...day, today: "2026-12-16" };
  await dailyCompanion(tomorrow);
  await dailyCompanion({ ...tomorrow, season: { elementId: "wood" } });
  expect(request).toHaveBeenCalledTimes(3);
});

it("оставляет знакомство до подтверждения и очищает при выходе", async () => {
  vi.mocked(request).mockResolvedValueOnce({ screen: { kind: "intro" } });
  await dailyCompanion(day);
  expect(await dailyCompanion(day)).toEqual({ kind: "intro" });
  rememberCompanion(day, null);
  expect(await dailyCompanion(day)).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
  clearMemberSnapshots();
  openMemberSnapshots(day.userId);
  await dailyCompanion(day);
  expect(request).toHaveBeenCalledTimes(2);
});

it("обновляет текст ожидающего экрана, без сети оставляет последнюю версию", async () => {
  const screen = { kind: "new-period", elementId: "water" } as const;
  rememberCompanion(day, screen);
  const updated = { ...screen, copy: { title: "Зима", text: "Время Воды" } };
  vi.mocked(request).mockResolvedValueOnce({ screen: updated }).mockRejectedValueOnce(new TypeError("offline"));
  expect(await dailyCompanion(day)).toEqual(updated);
  expect(await dailyCompanion(day)).toEqual(updated);
});

it("не сохраняет ошибку и отменённый ответ как успешную проверку", async () => {
  vi.mocked(request).mockRejectedValueOnce(new Error("offline"));
  await expect(dailyCompanion(day)).rejects.toThrow("offline");
  await dailyCompanion(day, AbortSignal.abort());
  await dailyCompanion(day);
  expect(request).toHaveBeenCalledTimes(3);
});
