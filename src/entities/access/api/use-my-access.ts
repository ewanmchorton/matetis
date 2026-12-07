"use client";

import { useEffect, useState } from "react";

import { request, type RequestError } from "@/shared/api/request";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";

import type { MyAccess } from "../model/types";

/**
 * Демо для GitHub Pages и разработки без входа: доступ открыт, экраны проходятся целиком.
 * ?demo=expired – «Срок подписки истёк», ?demo=request – тест пройден, доступа ещё нет.
 */
function demoAccess(): MyAccess {
  const demo = new URLSearchParams(window.location.search).get("demo");
  const status: MyAccess["status"] =
    demo === "expired"
      ? { kind: "expired", endedAt: "2026-01-01T00:00:00Z" }
      : demo === "request"
        ? { kind: "request" }
        : { kind: "active", until: "2099-01-01T00:00:00Z", daysLeft: 999, expiring: false };
  return { status, contact: "anna@example.ru", adminPhone: "+375293344101", adminTelegram: "vernojit" };
}

export type MyAccessState = { status: "loading" } | { status: "signed-out" } | { status: "ready"; access: MyAccess };

/**
 * Свой доступ с сервера (GET /api/access).
 * initial – доступ, уже узнанный сервером вместе со страницей: тогда запроса нет.
 */
export function useMyAccess(initial: MyAccess | null = null): MyAccessState {
  const [state, setState] = useState<MyAccessState>(() =>
    initial ? { status: "ready", access: initial } : { status: "loading" },
  );

  useEffect(() => {
    if (isStaticPrototype) {
      // Адрес страницы известен только в браузере, поэтому демо выбираем здесь.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: "ready", access: demoAccess() });
      return;
    }
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let current = initial;
    function schedule(delay: number) {
      clearTimeout(timer);
      timer = setTimeout(refresh, Math.min(Math.max(delay, 500), 2_147_000_000));
    }
    function scheduleOpening() {
      if (current?.status.kind === "scheduled") {
        schedule(Date.parse(current.status.startsAt) - Date.now());
      } else if (current && ["request", "expired", "none"].includes(current.status.kind)) {
        schedule(60_000);
      }
    }
    async function refresh() {
      if (controller) return;
      clearTimeout(timer);
      const pending = new AbortController();
      controller = pending;
      try {
        const access = await request<MyAccess>("/api/access", { signal: pending.signal });
        if (pending.signal.aborted) return;
        current = access;
        setState({ status: "ready", access });
        scheduleOpening();
      } catch (cause) {
        if (pending.signal.aborted) return;
        if ((cause as RequestError).status === 401) {
          current = null;
          setState(isDevelopment ? { status: "ready", access: demoAccess() } : { status: "signed-out" });
        } else {
          schedule(10_000);
        }
      } finally {
        controller = undefined;
      }
    }
    function onReturn() {
      if (document.visibilityState === "visible") void refresh();
    }
    if (initial) scheduleOpening();
    else void refresh();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("pageshow", onReturn);
    window.addEventListener("online", onReturn);
    return () => {
      controller?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("pageshow", onReturn);
      window.removeEventListener("online", onReturn);
    };
  }, [initial]);

  return state;
}
