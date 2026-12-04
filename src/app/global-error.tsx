"use client";

import { useEffect } from "react";

import { PageError } from "@/shared/ui/page-error";

import "./globals.css";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="ru">
      <body className="bg-muted">
        <title>Не получилось открыть экран</title>
        <PageError />
      </body>
    </html>
  );
}
