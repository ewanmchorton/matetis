"use client";

import { appPath } from "@/shared/config/app-path";
import { Button } from "./button";

export function PageError({ title = "Не получилось открыть экран" }: { title?: string }) {
  function goBack() {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    window.location.replace(window.location.hostname.startsWith("admin.") ? "/" : appPath("/"));
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <h1 className="type-section text-foreground">{title}</h1>
      <p className="type-secondary text-muted-foreground">Попробуйте снова или напишите в поддержку</p>
      <Button onClick={goBack}>Назад</Button>
    </main>
  );
}
