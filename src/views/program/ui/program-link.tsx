"use client";

import Link, { useLinkStatus } from "next/link";
import { createContext, useContext, useLayoutEffect, type ComponentProps } from "react";

export const ProgramNavigation = createContext<((pending: boolean) => void) | null>(null);

// Пока Next открывает выбранную карточку, программа ещё видна и её запросы
// могут завершиться. Отменённый переход тоже должен разблокировать спутника.
function NavigationStatus() {
  const { pending } = useLinkStatus();
  const report = useContext(ProgramNavigation);
  useLayoutEffect(() => {
    if (!pending || !report) return;
    report(true);
    return () => report(false);
  }, [pending, report]);
  return null;
}

export function ProgramLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}><NavigationStatus />{children}</Link>;
}
