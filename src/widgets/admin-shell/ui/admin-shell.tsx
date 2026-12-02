"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, ExternalLink, Image, Library, ListChecks, LockKeyhole, Users } from "lucide-react";

import type { PersonRole } from "@/shared/auth/roles";
import { APP_NAME } from "@/shared/config/brand";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "@/shared/ui/button";

// adminOnly – раздел не виден контент-менеджеру.
const allNav = [
  { href: routes.adminMatetis, label: "Матэтисы", icon: Users, adminOnly: true },
  { href: routes.adminElements, label: "Стихии", icon: Image },
  { href: routes.adminNavigator, label: "Навигатор", icon: Compass },
  { href: routes.adminPractices, label: "Практики", icon: ListChecks },
  { href: routes.adminLibrary, label: "Библиотека", icon: Library },
];

const roleLabels: Record<PersonRole, string> = {
  admin: "Администратор",
  content_manager: "Контент-менеджер",
  user: "Ученик",
};

/** На admin.домен в адресе нет /admin: «Матэтисы» – это корень, остальные разделы сразу под ним. */
function visiblePath(path: string, home: string, onAdminHost: boolean) {
  if (!onAdminHost) return path;
  if (path === home) return "/";
  if (path.startsWith("/admin/")) return path.slice("/admin".length);
  return path;
}

function isCurrent(pathname: string, href: string, home: string, onAdminHost: boolean) {
  if (pathname === href || pathname.startsWith(`${href}/`)) return true;
  return onAdminHost && href === home && pathname === routes.admin;
}

export function AdminShell({
  children,
  role,
  onAdminHost = false,
}: {
  children: ReactNode;
  role: PersonRole;
  onAdminHost?: boolean;
}) {
  const pathname = usePathname();
  const nav = allNav.filter((item) => role === "admin" || !item.adminOnly);
  const home = nav[0]?.href ?? routes.adminElements;

  return (
    <div className="flex min-h-dvh bg-muted/40">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-background p-4 md:flex">
        <SectionLink
          href={home}
          visible={visiblePath(home, home, onAdminHost)}
          onAdminHost={onAdminHost}
          className="mb-8 flex items-center gap-2 px-2 font-semibold"
        >
          <img
            src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/admin-icon-192.png`}
            alt=""
            className="size-8 rounded-lg"
          />
          <span className="tracking-[0.18em]">{APP_NAME}</span>
        </SectionLink>
        <p className="mb-2 px-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Админка
        </p>
        <nav aria-label="Разделы админки">
          <ul className="space-y-1">
            {nav.map((item) => {
              const active = isCurrent(pathname, item.href, home, onAdminHost);
              return (
                <li key={item.href}>
                  <SectionLink
                    href={item.href}
                    visible={visiblePath(item.href, home, onAdminHost)}
                    onAdminHost={onAdminHost}
                    current={active}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                      active
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <item.icon className="size-4" />
                    {item.label}
                  </SectionLink>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-auto space-y-2">
          <SectionLink
            href={routes.adminPassword}
            visible={visiblePath(routes.adminPassword, home, onAdminHost)}
            onAdminHost={onAdminHost}
            className={buttonVariants({ variant: "ghost", className: "w-full justify-start text-muted-foreground" })}
          >
            <LockKeyhole />
            Сменить пароль
          </SectionLink>
          <a
            href={routes.program}
            target="_blank"
            rel="noopener"
            onClick={(event) => {
              const host = window.location.hostname;
              if (!host.startsWith("admin.")) return;
              event.preventDefault();
              const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
              window.open(
                `${window.location.protocol}//${host.slice("admin.".length)}${base}${routes.program}`,
                "_blank",
                "noopener",
              );
            }}
            className={buttonVariants({ variant: "outline", className: "w-full justify-start" })}
          >
            <ExternalLink />
            Открыть приложение
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-4 border-b bg-background px-6 py-3">
          <nav aria-label="Разделы админки" className="flex min-w-0 flex-1 gap-1 overflow-x-auto md:hidden">
            {nav.map((item) => (
              <SectionLink
                key={item.href}
                href={item.href}
                visible={visiblePath(item.href, home, onAdminHost)}
                onAdminHost={onAdminHost}
                className={cn(
                  "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm",
                  pathname === item.href || (onAdminHost && item.href === home && pathname === routes.admin)
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground",
                )}
              >
                {item.label}
              </SectionLink>
            ))}
          </nav>
          <span className="ml-auto hidden text-sm sm:inline">{roleLabels[role]}</span>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

/** Обычная ссылка на admin.домен: Next иначе дописывает /app и адрес снова становится длинным. */
function SectionLink({
  href,
  visible,
  onAdminHost,
  className,
  current,
  children,
}: {
  href: string;
  visible: string;
  onAdminHost: boolean;
  className?: string;
  current?: boolean;
  children: ReactNode;
}) {
  if (onAdminHost) {
    return (
      <a href={visible} aria-current={current ? "page" : undefined} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={className}>
      {children}
    </Link>
  );
}
