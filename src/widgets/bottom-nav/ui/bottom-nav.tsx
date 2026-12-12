"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

import { routes } from "@/shared/config/routes";
import { useTabPreparation } from "@/shared/lib/tab-memory";
import { prepareTab, type Destination } from "./prepare-tab";
import { cn } from "@/shared/lib/utils";

/** Рисунки из design/icons. Обычная вкладка – как в файле, выбранная – цветом подписи. */
const icons: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_NAV_ICONS ?? "{}");
const tabs = [
  { href: routes.program, label: "Программа", icon: icons.program, destination: null },
  { href: routes.together, label: "Вместе", icon: icons.together, destination: "together" },
  { href: routes.library, label: "Библиотека", icon: icons.library, destination: "library" },
  { href: routes.profile, label: "Профиль", icon: icons.profile, destination: "profile" },
] as const;

/** Нижнее меню: плавающая панель, положение – docs/design-guide.md, раздел «Расположение». */
export function BottomNav({ offlinePath }: { offlinePath?: string } = {}) {
  const current = usePathname();
  const pathname = offlinePath ?? current;

  const router = useRouter();
  const memory = useTabPreparation();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const cancel = () => pending.current?.abort();
    window.addEventListener("popstate", cancel);
    window.addEventListener("pagehide", cancel);
    return () => {
      cancel();
      window.removeEventListener("popstate", cancel);
      window.removeEventListener("pagehide", cancel);
    };
  }, [pathname]);

  async function openTab(destination: Destination, href: string, controller: AbortController) {
    if (!memory) return;
    const source = window.location.href;
    // Если запрос или декодирование зависло, обычная страница покажет своё состояние загрузки или ошибку.
    const timeout = setTimeout(() => {
      if (!controller.signal.aborted && pending.current === controller && window.location.href === source) router.push(href);
      controller.abort();
    }, 3500);
    try {
      await prepareTab(destination, memory, controller.signal);
    } catch {
      // Ошибку сети и отсутствие доступа обрабатывает сама страница.
    } finally {
      clearTimeout(timeout);
    }
    if (!controller.signal.aborted && window.location.href === source) router.push(href);
  }

  return (
    <nav
      aria-label="Главное меню"
      className="fixed top-[calc(var(--app-viewport-bottom)-var(--nav-inset))] left-1/2 z-40 h-(--nav-height) w-[calc(min(100vw,440px)-2*var(--nav-side))] -translate-x-1/2 -translate-y-full rounded-3xl border border-white/60 bg-background/72 shadow-[0_4px_20px_rgb(41_44_40/0.08)] backdrop-blur-[6px]"
    >
      <ul className="grid h-full grid-cols-4">
        {tabs.map((tab) => {
          const active =
            tab.href === routes.profile
              ? pathname === routes.profile ||
                pathname.startsWith(`${routes.profile}/`) ||
                pathname.startsWith(`${routes.person}/`)
              : pathname === tab.href;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                onNavigate={(event) => {
                  pending.current?.abort();
                  if (!memory || active || !tab.destination) return;
                  event.preventDefault();
                  const controller = new AbortController();
                  pending.current = controller;
                  router.prefetch(tab.href);
                  void openTab(tab.destination, tab.href, controller);
                }}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 type-caption text-muted-foreground transition-colors",
                  active && "text-primary",
                )}
              >
                <span className="relative size-6">
                  {active ? (
                    <span
                      aria-hidden
                      className="absolute inset-0 bg-current"
                      style={{
                        maskImage: `url("${tab.icon}")`,
                        WebkitMaskImage: `url("${tab.icon}")`,
                        maskRepeat: "no-repeat",
                        WebkitMaskRepeat: "no-repeat",
                        maskPosition: "center",
                        WebkitMaskPosition: "center",
                        maskSize: "contain",
                        WebkitMaskSize: "contain",
                      }}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="absolute inset-0 bg-contain bg-center bg-no-repeat"
                      style={{ backgroundImage: `url("${tab.icon}")` }}
                    />
                  )}
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
