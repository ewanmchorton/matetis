import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearMemberSnapshots, confirmOfflineAccess, offlineMember, openMemberSnapshots, snapshotOwnerKey } from "@/shared/lib/member-snapshots";
import { demoProgram } from "../model/demo-program";
import { pendingMarks, reconcileProgram, saveOfflineMarks, syncOfflineMarks, weekKey } from "./offline-marks";

const base = demoProgram();
const mark = { kind: "practice", id: base.morning[0].id, done: true } as const;

beforeEach(() => {
  const values: Record<string, string> = {};
  vi.stubGlobal("localStorage", Object.assign(values, {
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => { values[key] = value; },
    removeItem: (key: string) => { delete values[key]; },
  }));
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("navigator", { onLine: false });
  localStorage.setItem(snapshotOwnerKey, base.userId);
  confirmOfflineAccess(base.userId, new Date(Date.now() + 60000).toISOString());
  localStorage.setItem(weekKey, JSON.stringify({ base, messages: [base.navigator], permits: { [base.today]: "test" } }));
});
afterEach(() => vi.unstubAllGlobals());

it("обновляет недельную копию сразу при ответе и сохраняет разрешения", () => {
  const updated = { ...base, morning: [{ ...base.morning[0], doneOn: base.today }] };
  reconcileProgram(updated);
  expect(JSON.parse(localStorage.getItem(weekKey)!)).toMatchObject({
    base: { morning: [{ doneOn: base.today }] }, permits: { [base.today]: "test" },
  });
});

it("не затирает неподтверждённую отметку и не удаляет её при ложном успехе", async () => {
  expect(saveOfflineMarks([mark])).toBe(true);
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("fetch", async () => new Response("<html>login</html>"));
  await expect(syncOfflineMarks()).rejects.toThrow("не подтвердил");
  expect(pendingMarks(base.userId)).toHaveLength(1);
  expect(reconcileProgram(base).morning[0].doneOn).toBe(base.today);
  vi.stubGlobal("fetch", async () => Response.json({ ok: true }));
  await syncOfflineMarks();
  expect(pendingMarks(base.userId)).toHaveLength(0);
});

it("не отправляет очередь предыдущего аккаунта от нового пользователя", async () => {
  expect(saveOfflineMarks([mark])).toBe(true);
  localStorage.setItem(snapshotOwnerKey, "second");
  vi.stubGlobal("navigator", { onLine: true });
  const post = vi.fn();
  vi.stubGlobal("fetch", post);
  await syncOfflineMarks();
  expect(post).not.toHaveBeenCalled();
});

it("после истечения сессии отправляет отметку только при возвращении владельца", async () => {
  vi.stubGlobal("document", { cookie: "" });
  expect(saveOfflineMarks([mark])).toBe(true);
  const send = vi.fn(async () => Response.json({ ok: true }));
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("navigator", { onLine: true });
  clearMemberSnapshots("expired");
  clearMemberSnapshots("expired");
  expect(offlineMember()).toBeUndefined();
  expect(localStorage.getItem(weekKey)).toBeNull();
  await syncOfflineMarks();
  expect(send).not.toHaveBeenCalled();
  openMemberSnapshots(base.userId);
  await syncOfflineMarks();
  expect(send).toHaveBeenCalledTimes(1);
  expect(pendingMarks(base.userId)).toHaveLength(0);
});

it.each(["logout", "change"])("очищает очередь при выходе или смене владельца (%s)", async mode => {
  vi.stubGlobal("document", { cookie: "" });
  expect(saveOfflineMarks([mark])).toBe(true);
  if (mode === "logout") clearMemberSnapshots();
  else {
    clearMemberSnapshots("expired");
    openMemberSnapshots("other");
  }
  expect(pendingMarks(base.userId)).toHaveLength(0);
  expect(pendingMarks("other")).toHaveLength(0);
});
