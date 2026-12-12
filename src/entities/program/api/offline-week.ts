import { request } from "@/shared/api/request";
import { offlineMember, writeSnapshot } from "@/shared/lib/member-snapshots";
import { toDateKey } from "@/shared/lib/date";
import { saveAudio } from "@/shared/pwa/offline-audio";
import { programFromWeek, type OfflineWeek } from "../model/offline-week";
import { programAudioSrc, programDeviceTimeZone } from "./my-program";

const weekKey = "matetis:member:v1:week";
const visitKey = "matetis:member:v1:visits";

export async function prepareWeek(owner: string, signal: AbortSignal) {
  if (!navigator.onLine || offlineMember()?.owner !== owner) return;
  const pack = await request<OfflineWeek>("/api/program/offline", { signal, priority: "low" });
  if (signal.aborted || pack.base.userId !== owner || offlineMember()?.owner !== owner) return;
  localStorage.setItem(weekKey, JSON.stringify(pack));
  const sources = new Set<string>();
  for (const choices of Object.values(pack.variants)) {
    for (const day of choices) {
      for (const item of [...day.morning, ...day.evening]) {
        if (item.audioVersion) sources.add(programAudioSrc(item.id, item.audioVersion));
      }
    }
  }
  for (const src of sources) {
    if (signal.aborted || offlineMember()?.owner !== owner) return;
    await saveAudio(owner, src);
  }
}

/** Проверяем дату до первого отображения, а также после сна телефона и в полночь. */
export function restoreDay(owner: string, now: Date) {
  try {
    const raw = localStorage.getItem(weekKey);
    if (!raw || offlineMember()?.owner !== owner) return;
    const pack: OfflineWeek = JSON.parse(raw);
    if (pack.base.userId !== owner || pack.base.timeZone !== programDeviceTimeZone()) return;
    const today = toDateKey(now);
    if (today <= pack.base.today) return;
    const saved = JSON.parse(localStorage.getItem(visitKey) ?? "null");
    const visits: string[] = saved?.owner === owner && Array.isArray(saved.days) ? saved.days : [];
    const program = programFromWeek(pack, today, visits, []);
    if (!program) return;
    if (!visits.includes(today)) {
      localStorage.setItem(visitKey, JSON.stringify({ owner, days: [...visits, today] }));
    }
    const snapshot = { status: "ready", program };
    writeSnapshot(owner, "program", snapshot);
  } catch { /* При неполной копии не подставляем вчерашние данные. */ }
}
