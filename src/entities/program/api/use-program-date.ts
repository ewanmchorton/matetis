"use client";

import { useEffect, useEffectEvent, useState } from "react";

import { isStaticPrototype } from "@/shared/config/env";
import { toDateKey } from "@/shared/lib/date";
import { inOfflineShell, openOfflineScreen } from "@/shared/pwa/offline-navigation";

/** Программа и открытое послание меняют дату в полночь и после сна телефона. */
export function useProgramDate(path: string, onCheck?: (today: string) => void) {
  const [day, setDay] = useState(() => toDateKey(new Date()));
  const checked = useEffectEvent((today: string) => onCheck?.(today));
  useEffect(() => {
    if (isStaticPrototype || inOfflineShell()) return;
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      clearTimeout(timer);
      if (document.hidden) return;
      const now = new Date();
      const today = toDateKey(now);
      if (today !== day && openOfflineScreen(path)) return;
      setDay(today);
      checked(today);
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(check, midnight.getTime() - now.getTime());
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [day, path]);
  return day;
}
