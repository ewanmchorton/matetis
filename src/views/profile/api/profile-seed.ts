"use client";

import { createContext, createElement, type ReactNode, useContext } from "react";

import type { InitialProfile } from "./profile.server";

const InitialProfileContext = createContext<InitialProfile | null>(null);

/** Профиль и журнал, посчитанные сервером вместе со страницей: экран не ждёт отдельных запросов. */
export function ProfileSeed({ value, children }: { value: InitialProfile | null; children: ReactNode }) {
  return createElement(InitialProfileContext, { value }, children);
}

export function useInitialProfile() {
  return useContext(InitialProfileContext);
}
