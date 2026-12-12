import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { confirmOfflineAccess, offlineMember, clearMemberSnapshots, openMemberSnapshots, readSnapshot, writeSnapshot } from "./member-snapshots";
import { toDateKey } from "./date";

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  });
  vi.stubGlobal("document", { cookie: "" });
  openMemberSnapshots("anna");
});
afterEach(() => vi.unstubAllGlobals());

it.each(["together", "library", "profile", "journal"])("восстанавливает %s только для действующего участника", key => {
  const data = { status: "ready", sample: key };
  writeSnapshot("anna", key, data);
  expect(readSnapshot("anna", key)).toEqual(data);
  expect(readSnapshot("ivan", key)).toBeUndefined();
  clearMemberSnapshots();
  writeSnapshot("anna", key, data);
  expect(readSnapshot("anna", key)).toBeUndefined();
  openMemberSnapshots("ivan");
  writeSnapshot("anna", key, data);
  expect(readSnapshot("ivan", key)).toBeUndefined();
});

it("на следующий день и при смене часового пояса запрашивает программу заново", () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 11, 12, 23, 59));
    const program = { userId: "anna", today: toDateKey(new Date()), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    const state = { status: "ready", program };
    writeSnapshot("anna", "program", state);
    expect(readSnapshot("anna", "program")).toEqual(state);
    writeSnapshot("anna", "program", { ...state, program: { ...program, timeZone: "missing" } } as typeof state);
    expect(readSnapshot("anna", "program")).toEqual(state);
    vi.setSystemTime(new Date(2026, 11, 13));
    expect(readSnapshot("anna", "program")).toBeUndefined();
  } finally { vi.useRealTimers(); }
});

it("открывает сохранённые разделы только до подтверждённого срока своего аккаунта", () => {
  const now = Date.now();
  const until = new Date(now + 60000).toISOString();
  expect(offlineMember(now)).toBeUndefined();
  confirmOfflineAccess("anna", until, now);
  expect(offlineMember(now)).toEqual({ owner: "anna", expires: now + 60000 });
  expect(offlineMember(now - 1)).toBeUndefined();
  expect(offlineMember(now + 60000)).toBeUndefined();
  openMemberSnapshots("ivan");
  confirmOfflineAccess("anna", until, now);
  expect(offlineMember(now)).toBeUndefined();
  confirmOfflineAccess("ivan", until, now);
  confirmOfflineAccess("ivan", null, now);
  expect(offlineMember(now)).toBeUndefined();
  confirmOfflineAccess("ivan", until, now);
  clearMemberSnapshots();
  openMemberSnapshots("ivan");
  expect(offlineMember(now)).toBeUndefined();
});

it("отклоняет повреждённый или истёкший срок", () => {
  confirmOfflineAccess("anna", "invalid");
  expect(offlineMember()).toBeUndefined();
  confirmOfflineAccess("anna", new Date(0).toISOString());
  expect(offlineMember()).toBeUndefined();
});
