"use client";

import { useLayoutEffect, useState } from "react";
import { openOfflineScreen, savedPath } from "@/shared/pwa/offline-navigation";
import { restoreDay } from "@/entities/program/api/offline-week";
import { toDateKey } from "@/shared/lib/date";
import { appPath } from "@/shared/config/app-path";
import { offlineMember, readSnapshot, snapshotOwnerKey } from "@/shared/lib/member-snapshots";
import { TabMemory } from "@/shared/lib/tab-memory";
import { BottomNav } from "@/widgets/bottom-nav";
import { ProgramPage } from "@/views/program";
import { PracticePage } from "@/views/practice";
import { NavigatorPage } from "@/views/navigator";
import { ProfilePage } from "@/views/profile";
import { JournalPage } from "@/views/profile/ui/journal-page";
import { TogetherPage } from "@/views/together";
import { LibraryPage } from "@/views/library";

const screens = {
  "/program": ["program", ProgramPage],
  "/navigator": ["program", NavigatorPage],
  "/profile": ["profile", ProfilePage],
  "/profile/journal": ["journal", JournalPage],
  "/together": ["together", TogetherPage],
  "/library": ["library", LibraryPage],
  "/library/element": ["library", LibraryPage],
  "/library/element?from=program": ["library", LibraryPage],
} as const;

function currentPath() {
  const path = location.pathname === appPath("/offline")
    ? new URLSearchParams(location.search).get("path") || "/program"
    : savedPath(location);
  return Object.hasOwn(screens, path) || /^\/practice\/[\w-]+$/.test(path) ? path : "/program";
}

function SavedScreen({ owner, path }: { owner: string; path: string }) {
  const practice = path.startsWith("/practice/");
  const [section, Screen] = practice ? screens["/program"] : screens[path as keyof typeof screens];
  const saved = readSnapshot(owner, section);
  const element = path.startsWith("/library/element");
  const tab = !element && !practice && path !== "/navigator" && path !== "/profile/journal";
  const content = !saved ? <p className="p-6">Для загрузки этого раздела нужен интернет.</p>
    : element ? <LibraryPage elementFrom={path.endsWith("?from=program") ? "program" : "library"} />
    : practice ? <PracticePage key={path} practiceId={path.slice("/practice/".length)} /> : <Screen />;
  return (
    <TabMemory owner={owner} offline>
      <div className={tab ? "flex flex-1 flex-col pb-[calc(max(var(--nav-bottom),var(--safe-bottom)-12px)+var(--nav-height))]" : "flex flex-1 flex-col"} onClickCapture={event => {
        const link = event.target instanceof Element && event.target.closest("a");
        if (!link || link.origin !== location.origin || !link.pathname.startsWith(appPath("/"))) return;
        const next = savedPath(link);
        if (!Object.hasOwn(screens, next) && !next.startsWith("/practice/")) return;
        event.preventDefault();
        event.stopPropagation();
        openOfflineScreen(next);
      }}>
        {content}
        {tab ? <BottomNav offlinePath={path} /> : null}
      </div>
    </TabMemory>
  );
}

export default function OfflinePage() {
  const [revision, setRevision] = useState(0);
  const [session, setSession] = useState<{ owner: string; path: string; day: string } | null>();
  // Сначала меняем содержимое, затем прокрутку. Иначе на мгновение виден верх старой программы.
  useLayoutEffect(() => {
    if (session?.path && window.scrollY) window.scrollTo({ top: 0, behavior: "instant" });
  }, [session?.path]);

  useLayoutEffect(() => {
    const owner = offlineMember()?.owner;
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      const member = offlineMember();
      if (!member || member.owner !== owner) {
        setSession(null);
        return;
      }
      const now = new Date();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      restoreDay(member.owner, now);
      setSession({ owner: member.owner, path: currentPath(), day: toDateKey(now) });
      timer = setTimeout(check, Math.min(2147000000, Math.max(1, Math.min(member.expires, midnight.getTime()) - Date.now())));
    }
    function changed(event: StorageEvent) {
      if (!event.key || event.key === snapshotOwnerKey) setSession(null);
      else check();
    }
    function saved() {
      check();
      setRevision(value => value + 1);
    }
    // Wi-Fi может работать всё время, даже если сервер временно недоступен.
    // Возвращаемся к обычной странице только после ответа приложения.
    let retry: ReturnType<typeof setTimeout>;
    let probe: AbortController | undefined;
    let delay = 3000;
    let disposed = false;
    function schedule() {
      clearTimeout(retry);
      if (disposed || document.hidden || !navigator.onLine) return;
      retry = setTimeout(reconnect, delay);
      delay = Math.min(delay * 2, 60000);
    }
    async function reconnect() {
      if (disposed || probe || document.hidden || !navigator.onLine) return;
      clearTimeout(retry);
      const controller = new AbortController();
      probe = controller;
      const timeout = setTimeout(() => controller.abort(), 6000);
      try {
        const response = await fetch(appPath("/api/access"), {
          signal: controller.signal, cache: "no-store", redirect: "error",
        });
        if (response.status !== 401 && response.status !== 403) {
          if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return;
          const access = await response.json();
          if (!access?.status?.kind) return;
        }
        if (disposed || document.hidden || controller.signal.aborted) return;
        if (Array.from(document.querySelectorAll("audio,video")).some(media =>
          media instanceof HTMLMediaElement && !media.paused && !media.ended)) return;
        location.replace(appPath(currentPath()));
        return;
      } catch {
        // Сохранённые данные остаются на устройстве до успешного подключения.
      } finally {
        clearTimeout(timeout);
        probe = undefined;
        schedule();
      }
    }
    function resume() {
      check();
      if (!document.hidden) {
        delay = 3000;
        void reconnect();
      }
    }
    schedule();
    check();
    window.addEventListener("matetis-offline-navigation", check);
    window.addEventListener("popstate", check);
    window.addEventListener("matetis-offline-saved", saved);
    window.addEventListener("online", reconnect);
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", check);
    document.addEventListener("visibilitychange", resume);
    return () => {
      disposed = true;
      probe?.abort();
      clearTimeout(retry);
      clearTimeout(timer);
      window.removeEventListener("matetis-offline-navigation", check);
      window.removeEventListener("popstate", check);
      window.removeEventListener("matetis-offline-saved", saved);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", check);
      document.removeEventListener("visibilitychange", resume);
    };
  }, []);
  return <div data-offline-shell className="flex flex-1 flex-col">
    {session ? <SavedScreen key={session.day + revision} {...session} /> : session === null && <div className="p-6">
      <p>Подключитесь к интернету, чтобы проверить доступ.</p>
      <a href={appPath("/program")}>Повторить</a>
    </div>}
  </div>;
}
