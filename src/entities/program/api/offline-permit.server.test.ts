import { afterEach, expect, it, vi } from "vitest";
import { offlinePermit, validPermit } from "./offline-permit.server";

afterEach(() => vi.unstubAllEnvs());

it("разрешение на отметку действует только для выданной даты, пояса и пользователя", () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-only-isolated-offline");
  const day = "2026-12-13";
  const zone = "Europe/Minsk";
  const signature = offlinePermit("one", day, zone);
  expect(validPermit("one", day, zone, signature)).toBe(true);
  expect(validPermit("two", day, zone, signature)).toBe(false);
  expect(validPermit("one", "2026-12-14", zone, signature)).toBe(false);
  expect(validPermit("one", day, "UTC", signature)).toBe(false);
  expect(validPermit("one", day, zone, "")).toBe(false);
});
