import { request } from "@/shared/api/request";
import type { Together } from "@/entities/together/server";
import { offlineMember, readSnapshot, writeSnapshot } from "@/shared/lib/member-snapshots";
import { toDateKey } from "@/shared/lib/date";
import { inOfflineShell } from "@/shared/pwa/offline-navigation";
import { saveBackground } from "@/shared/pwa/offline-backgrounds";
import { saveAudio } from "@/shared/pwa/offline-audio";
import { calendarVersion, programFromWeek, type OfflineWeek } from "../model/offline-week";
import { programAudioSrc, programDeviceTimeZone } from "./my-program";
import { applyMarks, pendingMarks, saveOfflineMarks, weekKey } from "./offline-marks";

export async function prepareWeek(owner: string, signal: AbortSignal) {
  if (inOfflineShell() || !navigator.onLine || offlineMember()?.owner !== owner || pendingMarks(owner).length) return;
  const pack = await request<OfflineWeek>("/api/program/offline", { signal, priority: "low" });
  if (signal.aborted || pack.calendarVersion !== calendarVersion ||
      pack.base.userId !== owner || offlineMember()?.owner !== owner) return;
  if (pendingMarks(owner).length) return;
  localStorage.setItem(weekKey, JSON.stringify(pack));
  const pictures = new Set(pack.days.flatMap(({ backgrounds }) =>
    [backgrounds.main, backgrounds.element, ...backgrounds.practice]));
  void Promise.allSettled([...pictures].map(path => path && saveBackground(owner, path, signal)));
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
    if (pack.calendarVersion !== calendarVersion || pack.base.userId !== owner || pack.base.timeZone !== programDeviceTimeZone()) return;
    const today = toDateKey(now);
    if (!pack.days.some(item => item.date === today)) return;
    if (today > pack.base.today) saveOfflineMarks([{ kind: "visit" }]);
    const items = pendingMarks(owner).map(entry => entry.item);
    const visits = items.filter(item => item.kind === "visit").map(item => item.day);
    const reads = items.filter(item => {
      if (item.kind !== "read") return false;
      const message = pack.messages[pack.days.findIndex(day => day.date === item.day)];
      return item.id === message?.messageId && item.cycleDay === message.cycleDay;
    }).map(item => item.day);
    const program = programFromWeek(pack, today, visits, reads);
    if (!program) return;
    const snapshot = { status: "ready", program: applyMarks(program, items) };
    writeSnapshot(owner, "program", snapshot);
    const together = readSnapshot<{ status: "ready"; data: Together }>(owner, "together");
    const card = together?.data.card;
    if (together && card?.kind === "active") {
      const latest = items.findLast(item => item.kind === "practice" && item.id === card.practice.id
        && item.day >= card.startsOn && item.day <= card.endsOn);
      if (latest?.kind === "practice") {
        const updated = { ...together, data: { ...together.data, card: { ...card, myDone: latest.done } } };
        writeSnapshot(owner, "together", updated);
      }
    }
  } catch { /* При неполной копии не подставляем вчерашние данные. */ }
}
