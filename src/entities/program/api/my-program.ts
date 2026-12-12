// Программа на сегодня – запрос из браузера.
import { appPath } from "@/shared/config/app-path";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";

import { reconcileProgram, syncOfflineMarks } from "./offline-marks";
import { demoProgram } from "../model/demo-program";

import type { MyProgram } from "./my-program.server";

/** Часовой пояс телефона: по нему сервер считает «сегодня». */
export function programDeviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "";
  }
}

const demoReadKey = "matetis:demo:navigator-read-day";

export function markDemoNavigatorRead() {
  localStorage.setItem(demoReadKey, demoProgram().today);
}

function demoProgramWithProgress() {
  const program = demoProgram();
  if (typeof window !== "undefined" && program.navigator && localStorage.getItem(demoReadKey) === program.today) {
    program.navigator.read = true;
    const today = program.week.find((day) => day.day === program.today);
    if (today) today.done = true;
    program.confirmedWeekDays = program.week.filter((day) => day.done).length;
  }
  return program;
}

export async function loadMyProgram(zone = programDeviceTimeZone(), signal?: AbortSignal) {
  if (isStaticPrototype) return Promise.resolve(demoProgramWithProgress());
  await syncOfflineMarks().catch(() => undefined);
  const program = await request<MyProgram>(`/api/program${zone ? `?tz=${encodeURIComponent(zone)}` : ""}`, { signal });
  return signal?.aborted ? program : reconcileProgram(program);
}

export function programAudioSrc(practiceId: string, version?: string) {
  return appPath(`/api/program/practices/${encodeURIComponent(practiceId)}/audio${version ? `?v=${encodeURIComponent(version)}` : ""}`);
}
