import { strengthProgress } from "../model/strength";
import { request } from "@/shared/api/request";
import { toDateKey } from "@/shared/lib/date";
import { offlineMember, snapshotOwnerKey } from "@/shared/lib/member-snapshots";
import { inOfflineShell } from "@/shared/pwa/offline-navigation";
import type { MyProgram } from "./my-program.server";
import type { OfflineWeek } from "../model/offline-week";

export const weekKey = "matetis:member:v1:week";
const prefix = "matetis:member:v1:pending:";
type Change = { kind: "visit" } | { kind: "read"; id: string; cycleDay: number } |
  { kind: "practice"; id: string; done: boolean };
type Pending = Change & { day: string; at: number; zone: string; signature: string };

export function pendingMarks(owner: string) {
  const key = prefix + encodeURIComponent(owner) + ":";
  return Object.keys(localStorage).filter(name => name.startsWith(key)).map(name => {
    const raw = localStorage.getItem(name);
    if (!raw) return null;
    return { name, raw, item: JSON.parse(raw) as Pending };
  }).filter(entry => entry !== null).sort((a, b) => a.item.at - b.item.at);
}

export function saveOfflineMarks(changes: Change[]) {
  if (!inOfflineShell() && navigator.onLine) return false;
  return enqueue(changes);
}

function enqueue(changes: Change[]) {
  const owner = offlineMember()?.owner;
  if (!owner) return false;
  const pack: OfflineWeek & { permits?: Record<string, string> } = JSON.parse(localStorage.getItem(weekKey) ?? "null");
  const now = new Date();
  const day = toDateKey(now);
  const signature = pack?.permits?.[day];
  if (!signature || pack.base.userId !== owner) return false;
  for (const change of changes) {
    const id = change.kind === "practice" ? change.id : "";
    const key = prefix + encodeURIComponent(owner) + ":" + day + ":" + change.kind + ":" + id;
    if (change.kind === "visit" && localStorage.getItem(key)) continue;
    const item: Pending = { ...change, day, at: now.getTime(), zone: pack.base.timeZone, signature };
    localStorage.setItem(key, JSON.stringify(item));
  }
  if (changes.some(change => change.kind !== "visit")) window.dispatchEvent(new Event("matetis-offline-saved"));
  return true;
}

// Wi-Fi может оставаться подключённым, когда сервер уже недоступен.
const latest = new Map<string, symbol>();
export async function sendOrQueueMark(change: Exclude<Change, { kind: "visit" }>, send: () => Promise<unknown>) {
  const owner = offlineMember()?.owner;
  if (!owner) { await send(); return; }
  const day = toDateKey(new Date());
  const key = owner + ":" + day + ":" + change.kind + ":" + change.id;
  const token = Symbol();
  latest.set(key, token);
  try {
    const queued = pendingMarks(owner).some(({ item }) =>
      item.day === day && item.kind === change.kind && item.id === change.id);
    if (queued && enqueue([change])) return;
    await send();
  } catch (error) {
    const status = (error as { status?: number })?.status;
    const unavailable = error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")
      || (status !== undefined && status >= 500);
    if (!unavailable || latest.get(key) !== token || offlineMember()?.owner !== owner ||
        day !== toDateKey(new Date()) || !enqueue([change])) throw error;
  } finally {
    if (latest.get(key) === token) latest.delete(key);
  }
}

export function applyMarks(program: MyProgram, items: (Change & { day: string })[]) {
  const days = new Set(program.week.map(row => row.day));
  const marks = items.filter(item => days.has(item.day));
  const map = (list: MyProgram["morning"], weekly = false) => list.map(practice => {
    if (practice.strength) {
      const dates = new Set(practice.strengthDays ?? (practice.doneOn ? [practice.doneOn] : []));
      for (const item of marks) {
        if (item.kind !== "practice" || item.id !== practice.id) continue;
        if (item.done) dates.add(item.day);
        else dates.delete(item.day);
      }
      return { ...practice, ...strengthProgress(program.today, [...dates]) };
    }
    let doneOn = practice.doneOn;
    for (const item of marks) {
      if (item.kind !== "practice" || practice.id !== item.id || (!weekly && item.day !== program.today)) continue;
      doneOn = item.done ? doneOn ?? item.day : null;
    }
    return { ...practice, doneOn };
  });
  const morning = map(program.morning);
  const evening = map(program.evening);
  const weekly = map(program.weekly, true);
  const read = marks.some(item => item.kind === "read" && item.day === program.today &&
    item.id === program.navigator?.messageId && item.cycleDay === program.navigator.cycleDay);
  const navigator = read && program.navigator ? { ...program.navigator, read: true } : program.navigator;
  const week = program.week.map(row => {
    const updates = marks.filter(item => item.day === row.day && item.kind !== "visit");
    if (!updates.length) return row;
    const done = row.day === program.today
      ? navigator?.read || [...morning, ...evening, ...weekly].some(item => item.doneOn === row.day)
      : row.done || updates.some(item => item.kind === "read" || (item.kind === "practice" && item.done));
    return { ...row, done: Boolean(done) };
  });
  return { ...program, morning, evening, weekly, navigator, week };
}

/** Недельная копия не должна отменять только что подтверждённую отметку. */
export function reconcileProgram(program: MyProgram) {
  try {
    if (offlineMember()?.owner !== program.userId) return program;
    const pending = pendingMarks(program.userId);
    if (pending.length) return applyMarks(program, pending.map(entry => entry.item));
    const raw = localStorage.getItem(weekKey);
    if (!raw) return program;
    const pack: OfflineWeek = JSON.parse(raw);
    if (pack.base.userId !== program.userId || pack.base.today !== program.today ||
        pack.base.timeZone !== program.timeZone || pack.base.programDay !== program.programDay ||
        pack.base.navigator?.messageId !== program.navigator?.messageId ||
        pack.base.navigator?.cycleDay !== program.navigator?.cycleDay) return program;
    if (JSON.stringify(pack.base) !== JSON.stringify(program)) {
      pack.base = program;
      if (program.navigator) pack.messages[0] = program.navigator;
      localStorage.setItem(weekKey, JSON.stringify(pack));
    }
  } catch { /* Отказ хранилища не должен блокировать онлайн-программу. */ }
  return program;
}

let sending: Promise<void> | undefined;
export async function syncOfflineMarks() {
  if (!navigator.onLine) return;
  if (sending) return sending;
  async function send() {
    const owner = localStorage.getItem(snapshotOwnerKey);
    if (!owner) return;
    for (const { name, raw, item } of pendingMarks(owner)) {
      if (localStorage.getItem(snapshotOwnerKey) !== owner) break;
      if (localStorage.getItem(name) !== raw) continue;
      const post = (body: string) => request<{ ok: boolean }>("/api/program/offline", {
        method: "POST", body, redirect: "error", signal: AbortSignal.timeout(12000),
      });
      const result = await post(raw).catch(async (error: unknown) => {
        // После смены ключа сервер может заново подтвердить только сегодняшний день.
        if ((error as { status?: number })?.status !== 403 || item.day !== toDateKey(new Date())) throw error;
        const pack = await request<OfflineWeek & { permits: Record<string, string> }>("/api/program/offline", {
          redirect: "error", signal: AbortSignal.timeout(12000),
        });
        const signature = pack?.permits?.[item.day];
        if (!signature || signature === item.signature || pack.base.userId !== owner ||
            pack.base.today !== item.day || pack.base.timeZone !== item.zone ||
            localStorage.getItem(snapshotOwnerKey) !== owner || localStorage.getItem(name) !== raw) throw error;
        return post(JSON.stringify({ ...item, signature }));
      });
      if (result?.ok !== true) throw new Error("Сервер не подтвердил отметку");
      if (localStorage.getItem(name) === raw) localStorage.removeItem(name);
    }
  }
  async function serialized() {
    if (navigator.locks) await navigator.locks.request("matetis-sync", send);
    else await send();
  }
  sending = serialized().finally(() => { sending = undefined; });
  return sending;
}
