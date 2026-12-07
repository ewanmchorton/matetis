"use client";

import { appPath } from "@/shared/config/app-path";
import { useCallback, useEffect, useState } from "react";

import type { ReadableBook } from "@/entities/library/model/readable-books";
import { Button } from "@/shared/ui/button";
import { ScreenLayout } from "@/widgets/screen-layout";

import { saveBook, savedBook } from "../lib/offline-books";
import { FixedReader } from "./fixed-reader";
import { FlowReader } from "./flow-reader";
import { ReaderChrome, type ReaderJump, type ReaderStatus } from "./reader-chrome";
import { readLook, writeLook, type ReaderLook } from "./reader-look";
import { readMarks, sameMark, toggleMark, type ReaderMark } from "./reader-marks";

/**
 * Читалка без кнопок на странице. Середина листа открывает меню:
 * закладка, оглавление, размер, шрифт, режим и возврат к списку.
 */
export function ReaderScreen({ book, onBack, offlineOnly = false }: { book: ReadableBook; onBack: () => void; offlineOnly?: boolean }) {
  const [data, setData] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chrome, setChrome] = useState(false);
  const [panel, setPanel] = useState<"main" | "settings" | "contents">("main");
  const [mode, setMode] = useState<"page" | "scroll">("page");
  const [look, setLook] = useState<ReaderLook>({ size: 17, font: "manrope" });
  const [marks, setMarks] = useState<ReaderMark[]>([]);
  const [status, setStatus] = useState<ReaderStatus | null>(null);
  const [jump, setJump] = useState<ReaderJump | null>(null);
  const [download, setDownload] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const textBook = book.format === "epub" || book.format === "fb2";

  // Настройки и закладки лежат в браузере: читаем их после открытия книги.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLook(readLook());
    setMarks(readMarks(book.id));
    setChrome(false);
    setPanel("main");
    setStatus(null);
  }, [book.id]);

  useEffect(() => {
    let cancel = false;
    // Другая книга: прежний файл и ошибка больше не относятся к экрану.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null);
    setError(null);
    const url = appPath(`/api/library/books/${book.id}`);
    const controller = new AbortController();
    async function open() {
      const local = await savedBook(book.id).catch(() => undefined);
      if (local) {
        const buffer = await local.arrayBuffer();
        if (!cancel) {
          setData(buffer);
          setDownload("saved");
        }
        return;
      }
      if (offlineOnly) throw new Error("Книга больше не сохранена на устройстве.");
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("Не удалось открыть файл книги.");
      const buffer = await response.arrayBuffer();
      if (!cancel) setData(buffer);
    }
    void open().catch((reason: unknown) => {
      if (!cancel) setError(reason instanceof Error ? reason.message : "Не удалось открыть книгу.");
    });
    return () => {
      cancel = true;
      controller.abort();
    };
  }, [book.id, offlineOnly]);

  const onStatus = useCallback((next: ReaderStatus) => {
    setStatus((current) => {
      if (!current) return next;
      if (
        current.page === next.page &&
        current.pageCount === next.pageCount &&
        current.slice === next.slice &&
        current.place === next.place &&
        current.chapters.length === next.chapters.length
      ) {
        return current;
      }
      return next;
    });
  }, []);

  function changeLook(next: ReaderLook) {
    setLook(next);
    writeLook(next);
  }

  function jumpTo(target: { page: number; slice: number }) {
    setJump({ ...target, n: Date.now() });
    setChrome(false);
    setPanel("main");
  }

  const here = status ? { page: status.page, slice: status.slice } : null;

  return (
    <ScreenLayout variant="page" hideHeading title={book.title}>
      {error && <p className="type-secondary text-muted-foreground">{error}</p>}
      {!data && !error && <p className="type-secondary text-muted-foreground">Открываем книгу…</p>}
      {(error || !data) && (
        <Button variant="outline" size="cta" className="border-white/60 bg-background/80" onClick={onBack}>
          К списку книг
        </Button>
      )}
      {data && (book.format === "pdf" || book.format === "djvu") && (
        <FixedReader
          bookId={book.id}
          format={book.format}
          data={data}
          mode={mode}
          chromeOpen={chrome}
          onToggleChrome={() => {
            setChrome((open) => !open);
            setPanel("main");
          }}
          onStatus={onStatus}
          jump={jump}
        />
      )}
      {data && (book.format === "epub" || book.format === "fb2") && (
        <FlowReader
          bookId={book.id}
          format={book.format}
          data={data}
          mode={mode}
          look={look}
          chromeOpen={chrome}
          onToggleChrome={() => {
            setChrome((open) => !open);
            setPanel("main");
          }}
          onStatus={onStatus}
          jump={jump}
        />
      )}
      {data && chrome && (
        <ReaderChrome
          title={book.title}
          author={book.author}
          status={status}
          textBook={textBook}
          mode={mode}
          onMode={setMode}
          look={look}
          onLook={changeLook}
          marked={Boolean(here && marks.some((mark) => sameMark(mark, here)))}
          marks={marks}
          panel={panel}
          onPanel={setPanel}
          onBack={onBack}
          onJump={jumpTo}
          onClose={() => {
            setChrome(false);
            setPanel("main");
          }}
          downloadAction={!offlineOnly && (
            <>
              <Button
                variant="outline"
                disabled={download === "saving" || download === "saved"}
                onClick={() => {
                  setDownload("saving");
                  void saveBook(book, data).then(() => setDownload("saved"), () => setDownload("failed"));
                }}
              >
                {download === "saved" ? "Скачано" : download === "saving" ? "Скачиваем…" : "Скачать для офлайна"}
              </Button>
              {download === "failed" && <p role="alert" className="type-caption">Не удалось скачать книгу. Проверьте подключение и свободное место.</p>}
            </>
          )}
          onToggleMark={() => {
            if (!here) return;
            setMarks(toggleMark(book.id, here));
          }}
        />
      )}
    </ScreenLayout>
  );
}
