"use client";

import { useEffect, useState } from "react";

import type { ReadableBook } from "@/entities/library/model/readable-books";
import { appPath } from "@/shared/config/app-path";
import { Button } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

import { removeBook, savedBooks } from "../lib/offline-books";
import { ReaderScreen } from "./reader-screen";

export function OfflineBooksScreen() {
  const [books, setBooks] = useState<ReadableBook[] | null>(null);
  const [book, setBook] = useState<ReadableBook | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void savedBooks()
      .then(setBooks)
      .catch(() => setError("Не удалось открыть скачанные книги."));
  }, []);

  async function remove(id: string) {
    try {
      await removeBook(id);
      setBooks((items) => items?.filter((item) => item.id !== id) ?? null);
    } catch {
      setError("Не удалось удалить книгу с устройства.");
    }
  }

  if (book) return <ReaderScreen key={book.id} book={book} offlineOnly onBack={() => setBook(null)} />;

  return (
    <ScreenLayout variant="page" title="Скачанные книги" background="11_books">
      {error && <p role="alert">{error}</p>}
      {books?.length === 0 && <p>Откройте книгу в библиотеке и нажмите «Скачать для офлайна» в меню чтения.</p>}
      {books?.map((item) => (
        <GlassCard key={item.id} className="space-y-2">
          <button type="button" className="block w-full text-left" onClick={() => setBook(item)}>
            <span className="block type-block">{item.title}</span>
            <span className="type-caption text-muted-foreground">{item.author}</span>
          </button>
          <Button variant="ghost" onClick={() => void remove(item.id)}>Удалить с устройства</Button>
        </GlassCard>
      ))}
      <a className="type-button text-primary" href={appPath("/library/")}>К библиотеке</a>
    </ScreenLayout>
  );
}
