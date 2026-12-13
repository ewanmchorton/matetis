"use client";

import { applyMarks, pendingMarks, saveOfflineMarks, sendOrQueueMark } from "@/entities/program/api/offline-marks";

import { useCallback, useEffect, useState } from "react";

import type { CompanionScreen } from "@/entities/companion";
import { prepareWeek } from "@/entities/program/api/offline-week";
import { loadMyProgram, programDeviceTimeZone } from "@/entities/program";
import type { MyProgram } from "@/entities/program/server";
import { request, type RequestError } from "@/shared/api/request";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";
import { inOfflineShell, openOfflineScreen } from "@/shared/pwa/offline-navigation";
import { toDateKey } from "@/shared/lib/date";
import { useContentRefresh } from "@/shared/lib/use-content-refresh";
import { usePendingSaves, useTabState } from "@/shared/lib/tab-memory";

export type ProgramState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; program: MyProgram };

/** ?demo=transition и ?demo=new-period – посмотреть экраны спутника без сервера (меню «Экраны»). */
function demoCompanionScreen(): CompanionScreen | null {
  if (!isDevelopment && !isStaticPrototype) return null;
  const demo = new URLSearchParams(window.location.search).get("demo");
  if (demo === "transition") return { kind: "transition", from: 3, to: 4 };
  if (demo === "new-period") return { kind: "new-period", elementId: "metal" };
  return null;
}

async function loadCompanionScreen(signal?: AbortSignal): Promise<CompanionScreen | null> {
  const demo = demoCompanionScreen();
  if (demo || isStaticPrototype) return demo;
  try {
    return (await request<{ screen: CompanionScreen | null }>("/api/program/companion", { signal })).screen;
  } catch {
    // Экран спутника не должен мешать программе: не загрузился – покажем в следующий раз.
    return null;
  }
}

/** Программа на сегодня и действия с ней: отметки практик, просмотр видео, экран спутника. */
export function useMyProgram(initialProgram: MyProgram | null = null) {
  const [state, setState, , accept] = useTabState<ProgramState>("program",
    initialProgram ? { status: "ready", program: initialProgram } : { status: "loading" },
  );
  useEffect(() => {
    if (state.status !== "ready" || isStaticPrototype) return;
    const controller = new AbortController();
    const handle = window.setTimeout(() => {
      void prepareWeek(state.program.userId, controller.signal).catch(() => undefined);
    }, 1000);
    return () => {
      controller.abort();
      window.clearTimeout(handle);
    };
  }, [state]);
  const owner = state.status === "ready" ? state.program.userId : null;
  useEffect(() => {
    if (!owner || isStaticPrototype) return;
    function restorePending() {
      if (!owner) return;
      try {
        const queued = pendingMarks(owner).map(entry => entry.item);
        if (queued.length) setState(current => current.status === "ready" && current.program.userId === owner
          ? { status: "ready", program: applyMarks(current.program, queued) } : current);
      } catch { /* Хранилище браузера может быть недоступно. */ }
    }
    restorePending();
    window.addEventListener("matetis-offline-saved", restorePending);
    return () => window.removeEventListener("matetis-offline-saved", restorePending);
  }, [owner, setState]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [companionScreen, setCompanionScreen] = useState<CompanionScreen | null>(null);

  const reload = useCallback(async () => {
    const companion = loadCompanionScreen().then(setCompanionScreen);
    try {
      accept({ status: "ready", program: await loadMyProgram() });
    } catch (loadError) {
      const { status, message } = loadError as RequestError;
      setState((current) => current.status === "ready" && status !== 401 && status !== 403 ? current : { status: "error", message });
    }
    await companion;
  }, [setState, accept]);

  const markCompanionSeen = async () => {
    const demo = demoCompanionScreen() !== null;
    setCompanionScreen(null);
    if (demo || isStaticPrototype) return;
    await request("/api/program/companion", { method: "POST" }).catch(() => undefined);
  };

  useEffect(() => {
    if (!isStaticPrototype) return;
    void loadCompanionScreen().then(setCompanionScreen);
    void loadMyProgram().then((program) => accept({ status: "ready", program }));
  }, [setState, accept]);

  const [day, setDay] = useState(() => toDateKey(new Date()));
  useEffect(() => {
    if (isStaticPrototype) return;
    let timer: ReturnType<typeof setTimeout>;
    function checkDay() {
      const now = new Date();
      const today = toDateKey(now);
      if (today !== day && !inOfflineShell() && openOfflineScreen("/program")) return;
      setDay(today);
      setState(current => current.status === "ready" && current.program.today !== today
        ? { status: "loading" } : current);
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      clearTimeout(timer);
      timer = setTimeout(checkDay, midnight.getTime() - now.getTime());
    }
    checkDay();
    document.addEventListener("visibilitychange", checkDay);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkDay);
    };
  }, [day, setState]);

  useContentRefresh(async (signal) => {
    const zone = programDeviceTimeZone();
    const savedZone = state.status === "ready" ? state.program.timeZone : undefined;
    try {
      const program = await loadMyProgram(zone === savedZone ? "" : zone, signal);
      if (signal.aborted) return;
      accept({ status: "ready", program });
      const screen = await loadCompanionScreen(signal);
      if (!signal.aborted) setCompanionScreen(screen);
    } catch (error) {
      if (signal.aborted) return;
      const { status, message } = error as RequestError;
      setState((current) => current.status === "ready" && status !== 401 && status !== 403 ? current : { status: "error", message });
    }
  }, `program:${day}`);

  async function run(action: () => Promise<unknown>) {
    // На GitHub Pages сервера нет: отметки живут только на экране.
    if (isStaticPrototype) return;
    setActionError(null);
    try {
      await action();
    } catch (actionFailure) {
      setActionError((actionFailure as Error).message);
    }
    await reload();
  }

  const setDone = (practiceIds: string[], done: boolean) => {
    try {
      if (state.status === "ready" && saveOfflineMarks(practiceIds.map(id => ({ kind: "practice", id, done })))) {
        const items = pendingMarks(state.program.userId).map(entry => entry.item);
        accept({ status: "ready", program: applyMarks(state.program, items) });
        return;
      }
    } catch {
      setActionError("Не удалось сохранить отметку на телефоне");
      return;
    }
    // Галочка ставится сразу, сервер подтверждает после.
    setState((current) => {
      if (current.status !== "ready") return current;
      const program = current.program;
      const mark = (list: MyProgram["morning"]) =>
        list.map((item) => (practiceIds.includes(item.id) ? { ...item, doneOn: done ? program.today : null } : item));
      const marked = { morning: mark(program.morning), evening: mark(program.evening), weekly: mark(program.weekly) };
      // Буква дня закрашивается, если сегодня отмечена хоть одна практика или прочитан навигатор – как на сервере.
      const todayDone =
        [...marked.morning, ...marked.evening, ...marked.weekly].some((item) => item.doneOn === program.today) ||
        Boolean(program.navigator?.read);
      const week = program.week.map((day) => (day.day === program.today ? { ...day, done: todayDone } : day));
      return { status: "ready", program: { ...program, ...marked, week } };
    });
    return run(() =>
      Promise.all(
        practiceIds.map((id) =>
          sendOrQueueMark({ kind: "practice", id, done }, () =>
            request(`/api/program/practices/${encodeURIComponent(id)}`, {
              method: "POST", body: JSON.stringify({ done }), signal: AbortSignal.timeout(10000),
            }),
          ),
        ),
      ),
    );
  };

  const pending = usePendingSaves();
  let visibleState = state;
  if (state.status === "ready" && pending.length) {
    const program = state.program;
    const mark = (list: MyProgram["morning"]) => list.map((item) =>
      pending.includes(`done:${item.id}`) ? { ...item, doneOn: program.today } : item,
    );
    visibleState = { status: "ready", program: {
      ...program,
      morning: mark(program.morning), evening: mark(program.evening),
      weekly: mark(program.weekly), awareness: mark(program.awareness),
      navigator: program.navigator && pending.includes("navigator") ? { ...program.navigator, read: true } : program.navigator,
    } };
  }
  return {
    state: visibleState,
    actionError,
    companionScreen,
    markCompanionSeen,
    setDone,
    markElementVideoSeen: () => run(() => request("/api/program/element-video", { method: "POST" })),
    markWelcomeVideoSeen: async (defer = false) => {
      await request("/api/program/welcome-video", { method: defer ? "PUT" : "POST", keepalive: true });
      setState((current) =>
        current.status === "ready"
          ? { status: "ready", program: { ...current.program, showWelcomeVideo: defer, welcomeReplay: defer } }
          : current,
      );
    },
  };
}
