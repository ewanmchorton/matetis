"use client";

import { appPath } from "@/shared/config/app-path";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { getElement, getElements, type ElementId } from "@/entities/element";
import { formatLabel, type BookFormat } from "@/entities/library/model/readable-books";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { previewElementPages, previewLibraryPractices } from "@/shared/demo/admin-preview";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";

type Recommendation = { id: string; title: string; author: string | null; year: number | null; coverUrl: string | null };
type ElementPage = {
  id: ElementId;
  videoUrl: string | null;
  body: string;
  books: Recommendation[];
  films: Recommendation[];
};
type Practice = {
  id: string;
  title: string;
  kind: "video" | "audio" | "text";
  body: string;
  videoUrl: string | null;
  hasAudio: boolean;
  imageUrl?: string;
};
type Book = { id: string; title: string; author: string; format: BookFormat; ready: boolean; coverUrl: string | null };
type Catalog = { elements: ElementPage[]; practices: Practice[]; books: Book[] };
const tabs = [
  { id: "elements", label: "Видео стихий" },
  { id: "practices", label: "Практики" },
  { id: "books", label: "Книги" },
] as const;

type Chapter = (typeof tabs)[number]["id"];

const elements = [...getElements()].sort((a, b) => Number(b.id === "water") - Number(a.id === "water"));
const openElementKey = "matetis.admin-library.open-element";

/** Раздел «Библиотека»: видео стихий, практики и книги. */
export function AdminLibraryPage() {
  const [chapter, setChapter] = useState<Chapter>("elements");
  const [catalog, setCatalog] = useState<Catalog | null>(
    isStaticPrototype
      ? { elements: previewElementPages(), practices: previewLibraryPractices(), books: [] }
      : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [elementId, setElementId] = useState<ElementId | null>("water");
  const [openPractice, setOpenPractice] = useState<string | null>(null);
  const [movingPractice, setMovingPractice] = useState(false);
  const [savingBook, setSavingBook] = useState(false);
  const [addingPractice, setAddingPractice] = useState(false);

  const load = useCallback(() => {
    if (isStaticPrototype) return;
    request<Catalog>("/api/admin/library/sections")
      .then(setCatalog)
      .catch((loadError: Error) => setError(loadError.message));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(openElementKey);
      const element = elements.find((item) => item.id === saved);
      if (saved === "closed" || element) {
        // Настройка этого браузера доступна только после загрузки страницы.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setElementId(element?.id ?? null);
      }
    } catch {
      // Если браузер запретил хранилище, состояние живёт до ухода со страницы.
    }
  }, []);

  function toggleElement(id: ElementId) {
    const next = elementId === id ? null : id;
    setElementId(next);
    try {
      localStorage.setItem(openElementKey, next ?? "closed");
    } catch {
      // Раскрытие работает и без сохранения настройки.
    }
  }

  async function run(task: () => Promise<Catalog>) {
    setError(null);
    try {
      setCatalog(await task());
      setAddingPractice(false);
      setOpenPractice(null);
    } catch (taskError) {
      setError((taskError as Error).message);
    }
  }

  async function movePractice(practices: Practice[], index: number, step: number) {
    const ids = practices.map(({ id }) => id);
    const target = index + step;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setMovingPractice(true);
    try {
      await run(() => request<Catalog>("/api/admin/library/practices", {
        method: "PATCH",
        body: JSON.stringify({ ids }),
      }));
    } finally {
      setMovingPractice(false);
    }
  }

  async function addBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    setSavingBook(true);
    try {
      await run(async () => {
        const updated = await request<Catalog>("/api/admin/library/books", { method: "POST", body });
        form.reset();
        return updated;
      });
    } finally {
      setSavingBook(false);
    }
  }

  if (!catalog) {
    return error ? (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    ) : (
      <p className="text-sm text-muted-foreground">Загружаем…</p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Библиотека</h1>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Разделы библиотеки">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={chapter === item.id}
            onClick={() => setChapter(item.id)}
            className={cn(
              "min-h-11 rounded-full border px-4 text-sm",
              chapter === item.id ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {chapter === "elements" && (
              <div className="space-y-2">
                {elements.map((element) => {
                  const page = catalog.elements.find((entry) => entry.id === element.id);
                  if (!page) return null;
                  const shown = elementId === element.id;
                  return (
                    <section key={element.id} className="overflow-hidden rounded-xl border">
                      <button type="button" className="flex min-h-12 w-full items-center gap-3 px-3 text-left" aria-expanded={shown} onClick={() => toggleElement(element.id)}>
                        <span className="flex-1 font-medium">{element.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {page.videoUrl ? "видео есть" : "видео нет"}
                          {page.books.length ? ` · книг ${page.books.length}` : ""}
                          {page.films.length ? ` · фильмов ${page.films.length}` : ""}
                        </span>
                        <ChevronDown className={cn("size-4 text-muted-foreground", shown && "rotate-180")} />
                      </button>
                      {shown && <ElementEditor page={page} onSaved={(next) => setCatalog(next)} onError={setError} />}
                    </section>
                  );
                })}
              </div>
            )}
            {chapter === "practices" && (
              <div className="space-y-3">
                <div className="sticky top-0 z-10 bg-muted/40 py-1">
                  {addingPractice ? (
                    <PracticeForm
                      submitLabel="Добавить практику"
                      onSubmit={(event) =>
                        void run(async () => {
                          const data = new FormData(event.currentTarget);
                          const saved = await savePracticeForm(data);
                          const file = data.get("audio");
                          const created = saved.practices.find((practice) => practice.title === String(data.get("title") ?? "").trim());
                          if (file instanceof File && file.size > 0 && created) await uploadAudio(created.id, file);
                          return request<Catalog>("/api/admin/library/sections");
                        })
                      }
                    />
                  ) : (
                    <Button variant="outline" className="h-11" onClick={() => setAddingPractice(true)}>
                      <Plus />
                      Добавить практику
                    </Button>
                  )}
                </div>
                {catalog.practices.map((practice, index) => (
                  <div key={practice.id} className="rounded-xl border p-3">
                    <div className="flex items-center gap-2">
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenPractice(openPractice === practice.id ? null : practice.id)}>
                        <span className="block font-medium">{practice.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {{ video: "Видео", audio: "Аудио", text: "Текст" }[practice.kind]}
                          {practice.kind === "audio" ? (practice.hasAudio ? " · файл есть" : " · файла ещё нет") : ""}
                        </span>
                      </button>
                      <div className="flex flex-wrap gap-1">
                        <Button variant="ghost" type="button" disabled={movingPractice || index === 0}
                          aria-label={`Выше: ${practice.title}`} onClick={() => void movePractice(catalog.practices, index, -1)}>
                          Выше
                        </Button>
                        <Button variant="ghost" type="button" disabled={movingPractice || index === catalog.practices.length - 1}
                          aria-label={`Ниже: ${practice.title}`} onClick={() => void movePractice(catalog.practices, index, 1)}>
                          Ниже
                        </Button>
                      </div>
                      {practice.id !== "welcome" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-11"
                          aria-label={`Удалить «${practice.title}»`}
                          onClick={() => {
                            if (!window.confirm(`Удалить «${practice.title}»?`)) return;
                            void run(() => request<Catalog>("/api/admin/library/practices", { method: "DELETE", body: JSON.stringify({ id: practice.id }) }));
                          }}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                    {openPractice === practice.id && (
                      <PracticeForm
                        practice={practice}
                        submitLabel="Сохранить"
                        onSubmit={(event) =>
                          void run(async () => {
                            const data = new FormData(event.currentTarget);
                            if (practice.id === "welcome") {
                              await request("/api/admin/library", {
                                method: "POST",
                                body: JSON.stringify({ slot: "welcome", videoUrl: String(data.get("video") ?? ""), body: String(data.get("body") ?? "") }),
                              });
                            } else {
                              await savePracticeForm(data, practice.id);
                              const file = data.get("audio");
                              if (file instanceof File && file.size > 0) await uploadAudio(practice.id, file);
                            }
                            return request<Catalog>("/api/admin/library/sections");
                          })
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
      {chapter === "books" && (
        <div className="space-y-4">
          <form className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2" onSubmit={(event) => void addBook(event)}>
            <Label className="grid gap-2">Название<Input name="title" required /></Label>
            <Label className="grid gap-2">Автор<Input name="author" required /></Label>
            <Label className="grid gap-2">Файл книги до 50 МБ<Input name="file" type="file" accept=".pdf,.djvu,.epub,.fb2" required /></Label>
            <Label className="grid gap-2">Обложка по желанию<Input name="cover" type="file" accept="image/jpeg,image/png,image/webp" /></Label>
            <Button type="submit" disabled={savingBook}>{savingBook ? "Загружаем…" : "Добавить книгу"}</Button>
          </form>
          {catalog.books.length === 0 && <p className="text-sm text-muted-foreground">Книг пока нет.</p>}
          <ul className="divide-y overflow-hidden rounded-2xl border bg-background">
            {catalog.books.map((book) => (
              <li key={book.id} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{book.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {book.author} · {formatLabel[book.format]} · {book.ready ? "файл на месте" : "файла нет на компьютере"}
                  </span>
                </span>
                <CoverControl
                  label={`Обложка «${book.title}»`}
                  imageUrl={book.coverUrl}
                  onFile={(file) => void run(() => uploadBookCover(book.id, file))}
                />
                <Button variant="ghost" type="button" aria-label={`Удалить «${book.title}»`} onClick={() => {
                  if (!window.confirm(`Удалить «${book.title}» из библиотеки?`)) return;
                  void run(() => request<Catalog>("/api/admin/library/books", { method: "DELETE", body: JSON.stringify({ id: book.id }) }));
                }}>
                  Удалить
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function uploadBookCover(id: string, file: File) {
  const body = new FormData();
  body.set("id", id);
  body.set("file", file);
  return request<Catalog>("/api/admin/library/books/cover", { method: "POST", body });
}

function savePracticeForm(data: FormData, id?: string) {
  if (id) data.set("id", id);
  const kind = data.get("kind");
  const body = kind === "text"
    ? data
    : JSON.stringify({ id, title: data.get("title"), body: data.get("body"), kind, videoUrl: data.get("video") });
  return request<Catalog>("/api/admin/library/practices", { method: "POST", body });
}

function uploadAudio(id: string, file: File) {
  const body = new FormData();
  body.set("id", id);
  body.set("file", file);
  return request("/api/admin/library/practices/audio", { method: "POST", body });
}

function ElementEditor({
  page,
  onSaved,
  onError,
}: {
  page: ElementPage;
  onSaved: (catalog: Catalog) => void;
  onError: (message: string | null) => void;
}) {
  const element = getElement(page.id);

  async function saveVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onError(null);
    try {
      await request("/api/admin/library", {
        method: "POST",
        body: JSON.stringify({ slot: page.id, videoUrl: String(data.get("video") ?? ""), body: String(data.get("body") ?? "") }),
      });
      onSaved(await request<Catalog>("/api/admin/library/sections"));
    } catch (saveError) {
      onError((saveError as Error).message);
    }
  }

  async function addItem(kind: "book" | "film", event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onError(null);
    try {
      const year = String(data.get("year") ?? "");
      onSaved(
        await request<Catalog>("/api/admin/library/recommendations", {
          method: "POST",
          body: JSON.stringify({
            elementId: page.id,
            kind,
            title: String(data.get("title") ?? ""),
            author: String(data.get("author") ?? ""),
            year: year ? Number(year) : null,
          }),
        }),
      );
      event.currentTarget.reset();
    } catch (saveError) {
      onError((saveError as Error).message);
    }
  }

  async function removeItem(id: string) {
    onError(null);
    try {
      onSaved(await request<Catalog>("/api/admin/library/recommendations", { method: "DELETE", body: JSON.stringify({ id }) }));
    } catch (saveError) {
      onError((saveError as Error).message);
    }
  }

  async function uploadCover(id: string, file: File) {
    const body = new FormData();
    body.set("id", id);
    body.set("file", file);
    onError(null);
    try {
      onSaved(await request<Catalog>("/api/admin/library/recommendations/cover", { method: "POST", body }));
    } catch (saveError) {
      onError((saveError as Error).message);
    }
  }

  return (
    <div className="space-y-5 border-t bg-muted/20 p-3">
      <form className="space-y-3" onSubmit={(event) => void saveVideo(event)}>
        <div className="space-y-1.5">
          <Label htmlFor={`${page.id}-url`}>Видео – ссылка на YouTube</Label>
          <Input id={`${page.id}-url`} name="video" className="h-11" placeholder="https://youtu.be/…" defaultValue={page.videoUrl ?? ""} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${page.id}-body`}>Текст под видео</Label>
          <Textarea id={`${page.id}-body`} name="body" className="min-h-40" defaultValue={page.body} />
        </div>
        <Button type="submit" className="h-11">
          Сохранить видео и текст
        </Button>
      </form>
      <RecommendationList
        title="Книги"
        items={page.books}
        onRemove={(id) => void removeItem(id)}
        onCover={(id, file) => void uploadCover(id, file)}
        note={(item) => item.author ?? ""}
      />
      <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => void addItem("book", event)}>
        <Input name="title" className="h-11" placeholder="Название книги" required aria-label={`Название книги, стихия ${element.name}`} />
        <Input name="author" className="h-11" placeholder="Автор" required aria-label="Автор книги" />
        <Button type="submit" variant="outline" className="h-11">
          Добавить книгу
        </Button>
      </form>
      <RecommendationList
        title="Фильмы"
        items={page.films}
        onRemove={(id) => void removeItem(id)}
        onCover={(id, file) => void uploadCover(id, file)}
        note={(item) => (item.year ? String(item.year) : "")}
      />
      <form className="grid gap-2 sm:grid-cols-[1fr_140px_auto]" onSubmit={(event) => void addItem("film", event)}>
        <Input name="title" className="h-11" placeholder="Название фильма" required aria-label={`Название фильма, стихия ${element.name}`} />
        <Input name="year" className="h-11" type="number" placeholder="Год" aria-label="Год фильма" />
        <Button type="submit" variant="outline" className="h-11">
          Добавить фильм
        </Button>
      </form>
    </div>
  );
}

function RecommendationList({
  title,
  items,
  note,
  onRemove,
  onCover,
}: {
  title: string;
  items: Recommendation[];
  note: (item: Recommendation) => string;
  onRemove: (id: string) => void;
  onCover: (id: string, file: File) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="font-medium">{title}</h3>
      {items.length === 0 && <p className="text-sm text-muted-foreground">Пока пусто.</p>}
      {items.map((item) => (
        <div key={item.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-sm">
            {item.title}
            {note(item) ? <span className="text-muted-foreground"> · {note(item)}</span> : null}
          </span>
          <CoverControl label={`Обложка «${item.title}»`} imageUrl={item.coverUrl} onFile={(file) => onCover(item.id, file)} />
          <Button variant="ghost" size="icon" className="size-11" aria-label={`Удалить «${item.title}»`} onClick={() => onRemove(item.id)}>
            <Trash2 />
          </Button>
        </div>
      ))}
    </div>
  );
}

function CoverControl({ label, imageUrl, onFile }: { label: string; imageUrl: string | null; onFile: (file: File) => void }) {
  return (
    <span className="flex items-center gap-2">
      {imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={appPath(imageUrl)} alt="" className="h-14 w-10 rounded-md object-cover" />
      )}
      <label className="inline-flex h-11 cursor-pointer items-center rounded-full border px-3 text-sm">
        {imageUrl ? "Заменить" : "Обложка"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label={label}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
      </label>
    </span>
  );
}

function PracticeForm({
  practice,
  submitLabel,
  onSubmit,
}: {
  practice?: Practice;
  submitLabel: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const welcome = practice?.id === "welcome";
  const [kind, setKind] = useState<Practice["kind"]>(practice?.kind ?? "video");
  return (
    <form className="mt-3 space-y-3 rounded-xl border bg-background p-3" onSubmit={onSubmit}>
      {!welcome && (
        <div className="space-y-1.5">
          <Label htmlFor={`title-${practice?.id ?? "new"}`}>Название</Label>
          <Input id={`title-${practice?.id ?? "new"}`} name="title" className="h-11" required defaultValue={practice?.title ?? ""} />
        </div>
      )}
      {!welcome && (
        <div className="space-y-1.5">
          <Label htmlFor={`kind-${practice?.id ?? "new"}`}>Тип</Label>
          <select
            id={`kind-${practice?.id ?? "new"}`}
            name="kind"
            className="h-11 w-full rounded-lg border bg-background px-3 text-sm"
            value={kind}
            onChange={(event) => setKind(event.target.value as Practice["kind"])}
          >
            <option value="video">Видео</option>
            <option value="audio">Аудио</option>
            <option value="text">Текст</option>
          </select>
        </div>
      )}
      {(welcome || kind === "video") && (
        <div className="space-y-1.5">
          <Label htmlFor={`video-${practice?.id ?? "new"}`}>Ссылка на YouTube</Label>
          <Input id={`video-${practice?.id ?? "new"}`} name="video" className="h-11" placeholder="https://youtu.be/…" defaultValue={practice?.videoUrl ?? ""} />
        </div>
      )}
      {!welcome && kind === "audio" && (
        <div className="space-y-1.5">
          <Label htmlFor={`audio-${practice?.id ?? "new"}`}>Аудиофайл</Label>
          <Input id={`audio-${practice?.id ?? "new"}`} name="audio" type="file" accept="audio/mpeg,audio/mp4,audio/wav,audio/webm" className="h-11" />
          {practice?.hasAudio && <p className="text-xs text-muted-foreground">Файл уже есть. Новый заменит его.</p>}
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor={`body-${practice?.id ?? "new"}`}>Текст</Label>
        <Textarea id={`body-${practice?.id ?? "new"}`} name="body" className="min-h-24" required={kind === "text"} defaultValue={practice?.body ?? ""} />
      </div>
      {kind === "text" && (
        <div className="space-y-2">
          <Label htmlFor={`image-${practice?.id ?? "new"}`}>Картинка</Label>
          {practice?.imageUrl && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- файл доступен с cookie сотрудника */}
              <img src={appPath(practice.imageUrl)} alt="" className="max-h-40 rounded-lg" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="removeImage" value="1" />
                Удалить картинку
              </label>
            </>
          )}
          <Input id={`image-${practice?.id ?? "new"}`} name="image" type="file" accept="image/jpeg,image/png,image/webp" className="h-11" />
        </div>
      )}
      <Button type="submit" className="h-11">
        {submitLabel}
      </Button>
    </form>
  );
}
