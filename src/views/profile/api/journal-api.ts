"use client";

import { useEffect, useLayoutEffect, useState } from "react";

import { request, type RequestError } from "@/shared/api/request";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";

import { demoJournal, type JournalNote } from "../model/journal";

export type JournalState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error"; message: string }
  | { status: "ready"; notes: JournalNote[] };

/** Последние заметки с сервера: повторный заход показывает их сразу, свежие докачиваются. */
let remembered: JournalNote[] | null = null;
let pending: Promise<JournalNote[]> | null = null;

function fetchJournal() {
  pending ??= request<{ notes: JournalNote[] }>("/api/profile/journal")
    .then((data) => (remembered = data.notes))
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** Открыли профиль: заметки начинают качаться, пока проверяется доступ. */
export function prefetchJournal() {
  if (!isStaticPrototype) fetchJournal().catch(() => undefined);
}

/** Свои заметки журнала. На GitHub Pages и без входа при разработке – тестовые записи. */
export function useJournal() {
  const [state, setState] = useState<JournalState>({ status: "loading" });

  useLayoutEffect(() => {
    if (!remembered) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "ready", notes: remembered });
  }, []);

  useEffect(() => {
    // На GitHub Pages сервера нет: записи заданы заранее.
    if (isStaticPrototype) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: "ready", notes: demoJournal });
      return;
    }
    fetchJournal()
      .then((notes) => setState({ status: "ready", notes }))
      .catch((error: RequestError) => {
        if (error.status === 401) {
          setState(isDevelopment ? { status: "ready", notes: demoJournal } : { status: "signed-out" });
        } else {
          setState({ status: "error", message: error.message });
        }
      });
  }, []);

  return state;
}
