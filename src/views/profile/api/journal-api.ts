"use client";

import { useEffect, useLayoutEffect, useState } from "react";

import { request, type RequestError } from "@/shared/api/request";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";

import { demoJournal, type JournalNote } from "../model/journal";
import { useInitialProfile } from "./profile-seed";

export type JournalState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error"; message: string }
  | { status: "ready"; notes: JournalNote[] };

/** Последние заметки с сервера: повторный заход показывает их сразу, свежие докачиваются. */
let remembered: JournalNote[] | null = null;

/** Свои заметки журнала. На GitHub Pages и без входа при разработке – тестовые записи. */
export function useJournal() {
  const initial = useInitialProfile()?.journal ?? null;
  const [state, setState] = useState<JournalState>({ status: "loading" });

  useLayoutEffect(() => {
    if (initial) remembered = initial;
    if (!remembered) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "ready", notes: remembered });
  }, [initial]);

  useEffect(() => {
    // Сервер уже прислал заметки вместе со страницей.
    if (initial) return;
    // На GitHub Pages сервера нет: записи заданы заранее.
    if (isStaticPrototype) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: "ready", notes: demoJournal });
      return;
    }
    request<{ notes: JournalNote[] }>("/api/profile/journal")
      .then((data) => {
        remembered = data.notes;
        setState({ status: "ready", notes: data.notes });
      })
      .catch((error: RequestError) => {
        if (error.status === 401) {
          setState(isDevelopment ? { status: "ready", notes: demoJournal } : { status: "signed-out" });
        } else {
          setState({ status: "error", message: error.message });
        }
      });
  }, [initial]);

  return state;
}
