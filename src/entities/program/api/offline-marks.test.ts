import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearMemberSnapshots, confirmOfflineAccess, offlineMember, openMemberSnapshots, snapshotOwnerKey } from "@/shared/lib/member-snapshots";
import { demoProgram } from "../model/demo-program";
import { applyMarks, sendOrQueueMark, pendingMarks, reconcileProgram, saveOfflineMarks, syncOfflineMarks, weekKey } from "./offline-marks";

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

it("при работающем Wi-Fi и недоступном сервере сохраняет отметку и запускает повторную отправку", async () => {
  vi.stubGlobal("navigator", { onLine: true });
  const saved = vi.fn();
  window.addEventListener("matetis-offline-saved", saved);
  const post = vi.fn().mockRejectedValue(new TypeError("Load failed"));
  await sendOrQueueMark(mark, post);
  expect(saved).toHaveBeenCalledOnce();
  expect(reconcileProgram(base).morning[0].doneOn).toBe(base.today);
  await sendOrQueueMark({ ...mark, done: false }, post);
  expect(pendingMarks(base.userId)).toHaveLength(1);
  expect(pendingMarks(base.userId)[0].item).toMatchObject({ done: false });
  vi.stubGlobal("fetch", async () => Response.json({ ok: true }));
  await syncOfflineMarks();
  expect(pendingMarks(base.userId)).toHaveLength(0);
});

it("не переносит отказ доступа или запоздалый сбой от другого владельца в очередь", async () => {
  vi.stubGlobal("navigator", { onLine: true });
  const denied = Object.assign(new Error("доступ"), { status: 403 });
  await expect(sendOrQueueMark(mark, async () => { throw denied; })).rejects.toBe(denied);
  await expect(sendOrQueueMark(mark, async () => {
    localStorage.setItem(snapshotOwnerKey, "second");
    throw new TypeError("Load failed");
  })).rejects.toThrow("Load failed");
  expect(pendingMarks(base.userId)).toHaveLength(0);
  expect(pendingMarks("second")).toHaveLength(0);
});

it("после смены ключа повторяет сегодняшнюю отметку с разрешением своего аккаунта", async () => {
  expect(saveOfflineMarks([mark])).toBe(true);
  const original = pendingMarks(base.userId)[0].item;
  vi.stubGlobal("navigator", { onLine: true });
  const post = vi.fn().mockResolvedValueOnce(Response.json({}, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ base, permits: { [base.today]: "renewed" } }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal("fetch", post);
  await syncOfflineMarks();
  expect(JSON.parse(post.mock.calls[2][1].body)).toEqual({ ...original, signature: "renewed" });
  expect(pendingMarks(base.userId)).toHaveLength(0);
});

it("не переносит старую отметку на другую дату или другого владельца при отказе", async () => {
  saveOfflineMarks([mark]);
  vi.stubGlobal("navigator", { onLine: true });
  for (const other of [{ ...base, userId: "other" }, { ...base, today: "2030-01-03" }, base]) {
    const post = vi.fn().mockResolvedValueOnce(Response.json({}, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ base: other, permits: { [base.today]: other === base ? "test" : "new" } }));
    vi.stubGlobal("fetch", post);
    await expect(syncOfflineMarks()).rejects.toMatchObject({ status: 403 });
    expect(post).toHaveBeenCalledTimes(2);
    expect(pendingMarks(base.userId)).toHaveLength(1);
  }
});

it("старая отметка не закрашивает другое задание и не мешает синхронизации практики", async () => {
  const stale = { kind: "read", id: "previous", cycleDay: 4 } as const;
  expect(saveOfflineMarks([stale, mark])).toBe(true);
  const current = { ...base, navigator: { ...base.navigator!, messageId: "current", cycleDay: 7, read: false } };
  expect(reconcileProgram(current).navigator?.read).toBe(false);
  vi.stubGlobal("navigator", { onLine: true });
  const post = vi.fn().mockResolvedValueOnce(Response.json({ ok: true, marked: false }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  vi.stubGlobal("fetch", post);
  await syncOfflineMarks();
  expect(post).toHaveBeenCalledTimes(2);
  expect(pendingMarks(base.userId)).toHaveLength(0);
});

it("без сети повторная синхронизация не удваивает дни медитации", () => {
  const program = demoProgram(new Date("2026-12-18T12:00:00Z"));
  const id = program.weekly[0].id;
  const changes = program.week.slice(0, 3).map(({ day }) => ({ kind: "practice" as const, id, day, done: true }));
  const two = applyMarks(program, changes.slice(0, 2));
  expect(two.weekly[0].doneOn).toBeNull();
  const three = applyMarks(two, changes);
  expect(three.weekly[0].strengthDays).toHaveLength(3);
  expect(three.weekly[0].doneOn).toBe(changes[2].day);
  expect(applyMarks(three, [{ ...changes[2], done: false }]).weekly[0]).toEqual(two.weekly[0]);
});
