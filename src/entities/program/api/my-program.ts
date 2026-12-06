// Программа на сегодня – запрос из браузера.
import { appPath } from "@/shared/config/app-path";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";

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

export function loadMyProgram(zone = programDeviceTimeZone(), signal?: AbortSignal) {
  if (isStaticPrototype) return Promise.resolve(demoProgram());
  return request<MyProgram>(`/api/program${zone ? `?tz=${encodeURIComponent(zone)}` : ""}`, { signal });
}

export function programAudioSrc(practiceId: string) {
  return appPath(`/api/program/practices/${encodeURIComponent(practiceId)}/audio`);
}
