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

export function applyMarks(program: MyProgram, items: Pending[]) {
  const days = new Set(program.week.map(row => row.day));
  const marks = items.filter(item => days.has(item.day));
  const map = (list: MyProgram["morning"], weekly = false) => list.map(practice => {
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
  const read = marks.some(item => item.kind === "read" && item.day === program.today);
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

let sending: Promise<void> | undefined;
export async function syncOfflineMarks() {
  if (!navigator.onLine || inOfflineShell()) return;
  if (sending) return sending;
  async function send() {
    const owner = localStorage.getItem(snapshotOwnerKey);
    if (!owner) return;
    for (const { name, raw } of pendingMarks(owner)) {
      if (localStorage.getItem(snapshotOwnerKey) !== owner) break;
      if (localStorage.getItem(name) !== raw) continue;
      await request("/api/program/offline", { method: "POST", body: raw });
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
