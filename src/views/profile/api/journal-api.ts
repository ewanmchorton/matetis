"use client";

import { useEffect } from "react";

import { request, type RequestError } from "@/shared/api/request";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";
import { useTabState } from "@/shared/lib/tab-memory";

import { demoJournal, type JournalNote } from "../model/journal";

export type JournalState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error"; message: string }
  | { status: "ready"; notes: JournalNote[] };

/** Свои заметки журнала. На GitHub Pages и без входа при разработке – тестовые записи. */
export function useJournal() {
  const [state, setState, , accept] = useTabState<JournalState>("journal", { status: "loading" });

  useEffect(() => {
    // На GitHub Pages сервера нет: записи заданы заранее.
    if (isStaticPrototype) {
      setState({ status: "ready", notes: demoJournal });
      return;
    }
    const controller = new AbortController();
    request<{ notes: JournalNote[] }>("/api/profile/journal", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) accept({ status: "ready", notes: data.notes });
      })
      .catch((error: RequestError) => {
        if (controller.signal.aborted) return;
        if (error.status === 401) {
          setState(isDevelopment ? { status: "ready", notes: demoJournal } : { status: "signed-out" });
        } else {
          setState((current) => current.status === "ready" && error.status !== 403 ? current : { status: "error", message: error.message });
        }
      });
    return () => controller.abort();
  }, [setState, accept]);

  return state;
}
