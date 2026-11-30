"use client";

import { useEffect, useState } from "react";

import { Button } from "@/shared/ui/button";
import { MobileFrame } from "@/widgets/mobile-frame";

const RELOAD_KEY = "matetis-error-reload";
/** Если страница упала снова за это время после перезагрузки – уже не перезагружаем, а показываем ошибку. */
const RELOAD_WINDOW_MS = 30_000;

/**
 * Экран ошибки вместо стандартного английского «This page couldn't load».
 * Частая причина – приложение обновили, пока экран был открыт, и файлов старой версии уже нет.
 * Поэтому сначала один раз перезагружаем страницу сами: она откроется в новой версии.
 */
export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  const [reloading, setReloading] = useState(true);

  useEffect(() => {
    console.error(error);
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last > RELOAD_WINDOW_MS) {
      window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      window.location.reload();
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReloading(false);
  }, [error]);

  if (reloading) return null;

  return (
    <MobileFrame>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="type-section text-foreground">Не получилось открыть экран</h1>
        <p className="type-secondary text-muted-foreground">Проверьте интернет и обновите страницу.</p>
        <Button onClick={() => window.location.reload()}>Обновить</Button>
      </main>
    </MobileFrame>
  );
}
