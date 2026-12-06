"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { people } from "@/entities/social";
import { request, type RequestError } from "@/shared/api/request";
import { authClient } from "@/shared/auth/client";
import { isDevelopment, isStaticPrototype } from "@/shared/config/env";

import { useInitialProfile } from "./profile-seed";

import type { ProfileData } from "../model/types";

/** Демо-данные: на GitHub Pages (там нет сервера) и при локальной разработке без входа. */
const demoProfile: ProfileData = {
  me: { name: "Анна", contact: "anna@example.ru", companionStage: 5, typeId: "t7", birthDate: "1992-03-14" },
  settings: {
    autoMatchConsent: true,
    phraseNotifications: true,
    phraseFromHour: 9,
    phraseToHour: 21,
    morningReminder: true,
    eveningReminder: false,
  },
  friends: people.slice(0, 12).map(({ id, name, typeId }) => ({ id, name, typeId })),
  incoming: [{ id: "olga", name: "Ольга" }],
};

export type ProfileState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "error"; message: string }
  | { status: "ready"; data: ProfileData; demo: boolean };

/** Последний ответ сервера: повторный заход в профиль показывает его сразу, свежий докачивается. */
let remembered: ProfileData | null = null;
let rememberedDemo = demoProfile;

/** Данные профиля и действия с ними. */
export function useProfile() {
  const initial = useInitialProfile()?.profile ?? null;
  const [state, setState] = useState<ProfileState>({ status: "loading" });
  const [actionError, setActionError] = useState<string | null>(null);
  const loadVersion = useRef(0);

  useLayoutEffect(() => {
    const data = initial && initial.me.contact !== remembered?.me.contact ? initial : remembered ?? initial;
    if (!data) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((current) => current.status === "loading" ? { status: "ready", data, demo: false } : current);
  }, [initial]);

  useEffect(() => {
    if (state.status !== "ready") return;
    if (state.demo) rememberedDemo = state.data;
    else remembered = state.data;
  }, [state]);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (isStaticPrototype) return setState({ status: "ready", data: rememberedDemo, demo: true });
    const version = ++loadVersion.current;
    const isCurrent = () => !signal?.aborted && version === loadVersion.current;
    try {
      const data = await request<ProfileData>("/api/profile", { signal });
      if (isCurrent()) setState({ status: "ready", data, demo: false });
    } catch (error) {
      if (!isCurrent()) return;
      const { status, message } = error as RequestError;
      if (status === 401) {
        remembered = null;
        // При разработке экран открывается и без входа – через меню «Экраны».
        setState(isDevelopment ? { status: "ready", data: rememberedDemo, demo: true } : { status: "signed-out" });
      } else {
        setState({ status: "error", message });
      }
    }
  }, []);

  useEffect(() => {
    // При возврате эффекты запускаются снова. Начальные данные могли устареть.
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const demo = state.status === "ready" && state.demo;

  function update(change: (data: ProfileData) => ProfileData) {
    setState((current) => (current.status === "ready" ? { ...current, data: change(current.data) } : current));
  }

  /** Фраза дня: согласие и промежуток. Вместе с ними сохраняется часовой пояс телефона. */
  async function setPhraseSettings(changes: Partial<ProfileData["settings"]>) {
    setActionError(null);
    const before = state.status === "ready" ? state.data.settings : null;
    update((data) => ({ ...data, settings: { ...data.settings, ...changes } }));
    if (demo) return;
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const settings = await request<ProfileData["settings"]>("/api/profile/settings", {
        method: "PATCH",
        body: JSON.stringify({ ...changes, timeZone }),
      });
      update((data) => ({ ...data, settings }));
    } catch (error) {
      if (before) update((data) => ({ ...data, settings: before }));
      setActionError((error as Error).message);
    }
  }

  async function setName(name: string) {
    if (!demo) {
      const { error } = await authClient.updateUser({ name });
      if (error) throw new Error(error.message || "Не удалось сохранить имя.");
    }
    update((data) => ({ ...data, me: { ...data.me, name } }));
  }

  /** Сервер пересчитывает квадрат Пифагора после изменения даты. */
  async function setBirthDate(birthDate: string) {
    if (!demo) {
      await request("/api/birth-reading", { method: "POST", body: JSON.stringify({ birthDate }) });
    }
    update((data) => ({ ...data, me: { ...data.me, birthDate } }));
  }

  async function answerRequest(personId: string, action: "accept" | "decline") {
    setActionError(null);
    if (demo) {
      return update((data) => {
        const person = data.incoming.find((p) => p.id === personId);
        return {
          ...data,
          incoming: data.incoming.filter((p) => p.id !== personId),
          friends: action === "accept" && person ? [...data.friends, { ...person, typeId: null }] : data.friends,
        };
      });
    }
    try {
      await request(`/api/friend-requests/${encodeURIComponent(personId)}`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      update((data) => ({ ...data, incoming: data.incoming.filter((person) => person.id !== personId) }));
      await load();
    } catch (error) {
      setActionError((error as Error).message);
    }
  }

  return { state, actionError, setActionError, setPhraseSettings, setName, setBirthDate, answerRequest };
}
