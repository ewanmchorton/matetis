"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { type MyAccess, useMyAccess } from "@/entities/access";
import { ContactAdminButtons, ContactAdminText } from "@/features/contact-admin";
import { clearMemberSnapshots, confirmOfflineAccess } from "@/shared/lib/member-snapshots";
import { openOfflineScreen } from "@/shared/pwa/offline-navigation";
import { syncOfflineMarks } from "@/entities/program/api/offline-marks";
import { isServerBuild } from "@/shared/config/env";
import { prepareOfflineShell } from "@/shared/pwa/offline-shell";
import { routes } from "@/shared/config/routes";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

const tabTitles: [string, string][] = [
  [routes.program, "Программа"],
  [routes.together, "Вместе"],
  [routes.library, "Библиотека"],
  [routes.profile, "Профиль"],
  [routes.person, "Профиль"],
];

/**
 * Вкладки приложения – только с доступом. Доступ закончился – «Срок подписки истёк».
 * Доступ ещё не открывали – назад к результату теста (там контакт администратора),
 * а если тест не пройден – к тесту. Не вошёл – на вход.
 */
export function AccessGate({ children, initial }: { children: ReactNode; initial: MyAccess | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const state = useMyAccess(initial);
  const kind = state.status === "ready" ? state.access.status.kind : null;

  useEffect(() => {
    if (!isServerBuild || kind !== "active") return;
    let retry: ReturnType<typeof setTimeout>;
    let delay = 3000;
    let disposed = false;
    function sync() {
      clearTimeout(retry);
      if (disposed || document.hidden || !navigator.onLine) return;
      void syncOfflineMarks().then(() => { delay = 3000; }).catch(error => {
        if (disposed || (error?.status >= 400 && error.status < 500)) return;
        retry = setTimeout(sync, delay);
        delay = Math.min(delay * 2, 60000);
      });
    }
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("matetis-offline-saved", sync);
    document.addEventListener("visibilitychange", sync);
    function navigate(event: MouseEvent) {
      if (navigator.onLine || event.defaultPrevented || event.button !== 0) return;
      const link = event.target instanceof Element && event.target.closest("a");
      if (!link || link.origin !== location.origin) return;
      const scope = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      const path = link.pathname.slice(scope.length);
      if (!/^\/(program|profile|profile\/journal|navigator|together|library|practice\/[\w-]+)$/.test(path)) return;
      if (openOfflineScreen(path)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("click", navigate, true);
    const handle = window.setTimeout(() => void prepareOfflineShell().catch(() => undefined), 1500);
    return () => {
      disposed = true;
      clearTimeout(retry);
      window.removeEventListener("online", sync);
      window.removeEventListener("matetis-offline-saved", sync);
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("click", navigate, true);
      window.clearTimeout(handle);
    };
  }, [kind]);

  useEffect(() => {
    if (state.status === "signed-out") clearMemberSnapshots("expired");
    if (state.status !== "ready" || !state.access.owner) return;
    if (initial?.owner && initial.owner !== state.access.owner) {
      clearMemberSnapshots();
      window.location.reload();
      return;
    }
    const { owner, status } = state.access;
    confirmOfflineAccess(owner, status.kind === "active" ? status.until : null);
  }, [state, initial]);

  useEffect(() => {
    if (state.status === "signed-out") router.replace(routes.auth);
    if (kind === "request" || kind === "scheduled") router.replace(routes.typeResult);
    if (kind === "none") router.replace(routes.typeTest);
  }, [state.status, kind, router]);

  if (state.status !== "ready") return null;
  if (initial?.owner && state.access.owner !== initial.owner) return null;
  if (kind === "staff" || kind === "active") return children;
  if (kind !== "expired") return null;

  const title = tabTitles.find(([href]) => pathname.startsWith(href))?.[1] ?? "Программа";
  return (
    <ScreenLayout variant="page" background="04_expired" title={title}>
      <GlassCard aria-labelledby="access-expired-title" className="space-y-2">
        <h2 id="access-expired-title" className="type-section text-foreground">
          Срок подписки истёк
        </h2>
        <p className="type-secondary text-muted-foreground">
          <ContactAdminText access={state.access} purpose="renew" />
        </p>
        <div className="pt-2">
          <ContactAdminButtons access={state.access} purpose="renew" />
        </div>
      </GlassCard>
    </ScreenLayout>
  );
}
