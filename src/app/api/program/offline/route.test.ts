import { expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@/entities/access/server", () => ({ hasAccess: async () => true }));
vi.mock("@/entities/program/api/offline-permit.server", () => ({ validPermit: () => true }));
vi.mock("@/entities/program/api/my-program.server", () => ({
  todayFor: async () => "2026-12-14",
  markNavigatorRead: async () => ({ ok: true, marked: false }),
}));
vi.mock("@/entities/together/server", () => ({}));
vi.mock("@/shared/api/route-helpers", () => ({
  readJsonObject: (request: Request) => request.json(),
  withUser: (handler: (user: { id: string }) => Promise<unknown>) => handler({ id: "reader" }),
}));

it("отвечает, что устаревшее задание не отмечено, чтобы очередь продолжила работу", async () => {
  const request = new Request("https://example.test/api/program/offline", {
    method: "POST",
    body: JSON.stringify({ kind: "read", day: "2026-12-14", zone: "Europe/Minsk", at: Date.now(), id: "old", cycleDay: 4 }),
  });
  await expect(POST(request)).resolves.toEqual({ ok: true, marked: false });
});
