"use client";

import { useEffect, useLayoutEffect, useState } from "react";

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

/** Уже узнанный доступ. Новый экран не ждёт повторный запрос и не мигает пустым кадром. */
let remembered: MyAccessState | null = null;

function remember(next: MyAccessState) {
  remembered = next;
  return next;
}

/**
 * Свой доступ с сервера (GET /api/access).
 * initial – доступ, уже узнанный сервером вместе со страницей: тогда запроса нет.
 */
export function useMyAccess(initial: MyAccess | null = null): MyAccessState {
  const [state, setState] = useState<MyAccessState>(() =>
    initial ? { status: "ready", access: initial } : { status: "loading" },
  );

  useLayoutEffect(() => {
    if (initial || !remembered) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(remembered);
  }, [initial]);

  useEffect(() => {
    if (initial) {
      remember({ status: "ready", access: initial });
      return;
    }
    if (isStaticPrototype) {
      // Адрес страницы известен только в браузере, поэтому демо выбираем здесь.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState(remember({ status: "ready", access: demoAccess() }));
      return;
    }
    request<MyAccess>("/api/access")
      .then((access) => setState(remember({ status: "ready", access })))
      .catch((error: RequestError) => {
        if (error.status === 401 && isDevelopment) return setState(remember({ status: "ready", access: demoAccess() }));
        // Ошибка сети или не вошёл: экраны сами отправят на вход, доступ не открываем.
        setState(remember({ status: "signed-out" }));
      });
  }, [initial]);

  return state;
}
