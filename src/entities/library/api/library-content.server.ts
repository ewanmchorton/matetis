// Разделы библиотеки: страница стихии, редкие практики и уже лежащие на диске книги.
import { randomUUID } from "node:crypto";
import { access, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { and, asc, eq, sql } from "drizzle-orm";

import { formatLabel, type BookFormat } from "@/entities/library/model/readable-books";
import { assertStaff } from "@/shared/auth/assert-admin";
import { db, elementRecommendation, libraryBook, libraryPractice, programVideo } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";

const elementIds = ["wood", "fire", "earth", "metal", "water"] as const;
type ElementId = (typeof elementIds)[number];
type RecommendationKind = "book" | "film";
type PracticeKind = "video" | "audio" | "text";
const practiceImageRoot = path.resolve("private/library-practice-images");

const audioRoot = path.resolve(process.cwd(), "private", "library-audio");
const bookRoot = path.resolve(process.cwd(), "private", "library-books");
const coverRoot = path.resolve(process.cwd(), "private", "library-covers");
const maxAudioBytes = 30 * 1024 * 1024;
const maxCoverBytes = 8 * 1024 * 1024;
const imageExtensions: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const audioExtensions: Record<string, string> = {
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/wav": ".wav",
  "audio/webm": ".webm",
};

export type LibraryRecommendation = {
  id: string;
  title: string;
  author: string | null;
  year: number | null;
  /** Адрес обложки. Пусто – картинки ещё нет. */
  coverUrl: string | null;
};

export type LibraryElementPage = {
  id: ElementId;
  videoUrl: string | null;
  body: string;
  books: LibraryRecommendation[];
  films: LibraryRecommendation[];
};

export type LibraryPracticeItem = {
  id: string;
  title: string;
  kind: PracticeKind;
  body: string;
  videoUrl: string | null;
  hasAudio: boolean;
  audioVersion?: string;
  imageUrl?: string;
};

export type LibraryBookItem = {
  id: string;
  title: string;
  author: string;
  format: BookFormat;
  /** Файл уже лежит в private/library-books. */
  ready: boolean;
  /** Адрес обложки. Пусто – картинки ещё нет. */
  coverUrl: string | null;
};

function asElement(value: unknown): ElementId {
  const id = elementIds.find((item) => item === value);
  if (!id) throw new AppError("invalid_element", "Выберите стихию");
  return id;
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function youTubeUrl(value: unknown): string | null {
  const videoUrl = text(value);
  if (!videoUrl) return null;
  let url: URL;
  try {
    url = new URL(videoUrl);
  } catch {
    throw new AppError("invalid_video", "Нужна ссылка на YouTube");
  }
  const host = url.hostname.replace(/^www\./, "");
  if (host !== "youtu.be" && host !== "youtube.com" && host !== "m.youtube.com") {
    throw new AppError("invalid_video", "Нужна ссылка на YouTube");
  }
  return videoUrl;
}

async function fileReady(file: string) {
  try {
    await access(path.join(bookRoot, file));
    return true;
  } catch {
    return false;
  }
}

async function coverAddress(kind: "recommendation" | "book", id: string, fileName?: string | null) {
  const full = fileName && coverFile(fileName);
  if (!full) return null;
  const file = await stat(full).catch(() => null);
  return file ? `/api/library/cover/${kind}/${id}?v=${file.mtimeMs}` : null;
}

function imageType(fileName: string) {
  if (fileName.endsWith(".png")) return "image/png";
  if (fileName.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function coverFile(fileName: string) {
  const full = path.resolve(coverRoot, fileName);
  if (full !== path.join(coverRoot, fileName)) return null;
  return full;
}

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function findLibraryBook(id: string) {
  if (!uuid.test(id)) return null;
  const [book] = await db.select().from(libraryBook).where(eq(libraryBook.id, id)).limit(1);
  return book ?? null;
}

export async function listLibraryBooks(): Promise<LibraryBookItem[]> {
  const books = await db.select().from(libraryBook).orderBy(asc(libraryBook.title), asc(libraryBook.id));
  return Promise.all(books.map(async ({ id, title, author, format, fileName, coverPath }) => ({
    id, title, author, format,
    ready: await fileReady(fileName),
    coverUrl: await coverAddress("book", id, coverPath),
  })));
}

export async function addLibraryBook(
  viewerId: string,
  input: { title: unknown; author: unknown; file: unknown; cover?: unknown },
) {
  await assertStaff(viewerId);
  const title = text(input.title);
  const author = text(input.author);
  if (!title || !author) throw new AppError("empty_book", "Укажите название и автора");
  const file = input.file;
  if (!(file instanceof File) || !file.size) throw new AppError("empty_file", "Выберите файл книги");
  if (file.size > 50 * 1024 * 1024) throw new AppError("file_too_big", "Книга больше 50 МБ");
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  const format = Object.keys(formatLabel).find((key): key is BookFormat => key === extension);
  if (!format) throw new AppError("invalid_file", "Выберите PDF, DJVU, EPUB или FB2");

  const id = randomUUID();
  const fileName = `${id}.${format}`;
  const target = path.join(bookRoot, fileName);
  let coverPath: string | null = null;
  await mkdir(bookRoot, { recursive: true });
  try {
    await writeFile(target, Buffer.from(await file.arrayBuffer()), { flag: "wx" });
    if (input.cover instanceof File && input.cover.size) coverPath = await writtenCover(input.cover, `book-${id}`);
    await db.insert(libraryBook).values({ id, title, author, format, fileName, coverPath });
  } catch (error) {
    await removeBookFiles(fileName, coverPath);
    throw error;
  }
  return libraryCatalog();
}

async function removeBookFiles(fileName: string, coverPath: string | null) {
  await rm(path.join(bookRoot, fileName), { force: true }).catch(console.error);
  const cover = coverPath && coverFile(coverPath);
  if (cover) await rm(cover, { force: true }).catch(console.error);
}

export async function deleteLibraryBook(viewerId: string, id: unknown) {
  await assertStaff(viewerId);
  if (typeof id !== "string" || !uuid.test(id)) throw new AppError("not_found", "Книга не найдена");
  const [book] = await db.delete(libraryBook).where(eq(libraryBook.id, id)).returning();
  if (book) await removeBookFiles(book.fileName, book.coverPath);
  return libraryCatalog();
}

/** Страницы стихий, практики и книги. Для админки и для экрана библиотеки. */
export async function libraryCatalog() {
  const [videos, recommendations, practices, books] = await Promise.all([
    db.select().from(programVideo),
    db.select().from(elementRecommendation).orderBy(asc(elementRecommendation.position)),
    db.select().from(libraryPractice).orderBy(asc(libraryPractice.position), asc(libraryPractice.id)),
    listLibraryBooks(),
  ]);
  const elements: LibraryElementPage[] = await Promise.all(elementIds.map(async (id) => {
    const video = videos.find((item) => item.slot === id);
    const rows = recommendations.filter((item) => item.elementId === id);
    const toItem = async (row: (typeof rows)[number]): Promise<LibraryRecommendation> => ({
      id: row.id,
      title: row.title,
      author: row.author,
      year: row.year,
      coverUrl: await coverAddress("recommendation", row.id, row.coverPath),
    });
    return {
      id,
      videoUrl: video?.videoUrl ?? null,
      body: video?.body ?? "",
      books: await Promise.all(rows.filter((item) => item.kind === "book").map(toItem)),
      films: await Promise.all(rows.filter((item) => item.kind === "film").map(toItem)),
    };
  }));
  const welcome = videos.find((item) => item.slot === "welcome");
  const practiceItems: LibraryPracticeItem[] = practices.map((item) => ({
    id: item.id,
    title: item.title,
    kind: item.kind,
    body: item.body,
    videoUrl: item.videoUrl,
    hasAudio: Boolean(item.audioPath),
    audioVersion: item.audioPath ?? undefined,
    imageUrl: item.kind === "text" && item.imagePath ? `/api/library/practice-image/${item.id}?v=${encodeURIComponent(item.imagePath)}` : undefined,
  }));
  const welcomePosition = welcome?.libraryPosition;
  const welcomeIndex = welcomePosition == null
    ? practiceItems.length
    : practices.filter((item) => item.position < welcomePosition).length;
  practiceItems.splice(welcomeIndex, 0, {
    id: "welcome",
    title: "Приветственное видео",
    kind: "video",
    body: welcome?.body ?? "",
    videoUrl: welcome?.videoUrl ?? null,
    hasAudio: false,
  });
  return { elements, practices: practiceItems, books };
}

export async function libraryCatalogForStaff(viewerId: string) {
  await assertStaff(viewerId);
  return libraryCatalog();
}

export async function addRecommendation(
  viewerId: string,
  input: { elementId?: unknown; kind?: unknown; title?: unknown; author?: unknown; year?: unknown },
) {
  await assertStaff(viewerId);
  const elementId = asElement(input.elementId);
  const kind: RecommendationKind | null = input.kind === "book" || input.kind === "film" ? input.kind : null;
  if (!kind) throw new AppError("invalid_kind", "Выберите книгу или фильм");
  const title = text(input.title);
  if (!title) throw new AppError("empty_title", "Напишите название");
  const author = kind === "book" ? text(input.author) || null : null;
  const rawYear = typeof input.year === "string" ? Number(input.year) : input.year;
  const year = typeof rawYear === "number" && Number.isInteger(rawYear) && rawYear > 1800 ? rawYear : null;
  const [max] = await db
    .select({ value: sql<number>`coalesce(max(${elementRecommendation.position}), 0)` })
    .from(elementRecommendation)
    .where(and(eq(elementRecommendation.elementId, elementId), eq(elementRecommendation.kind, kind)));
  await db.insert(elementRecommendation).values({
    elementId,
    kind,
    title,
    author,
    year,
    position: Number(max?.value ?? 0) + 1,
  });
  return libraryCatalog();
}

export async function deleteRecommendation(viewerId: string, id: unknown) {
  await assertStaff(viewerId);
  if (typeof id !== "string") return libraryCatalog();
  const [row] = await db.delete(elementRecommendation).where(eq(elementRecommendation.id, id)).returning();
  if (row?.coverPath) {
    const full = coverFile(row.coverPath);
    if (full) await rm(full, { force: true });
  }
  return libraryCatalog();
}

async function writtenCover(file: unknown, name: string) {
  if (!(file instanceof File)) throw new AppError("empty_file", "Выберите картинку");
  if (file.size > maxCoverBytes) throw new AppError("file_too_big", "Картинка больше 8 МБ");
  const extension = imageExtensions[file.type];
  if (!extension) throw new AppError("invalid_file", "Нужна картинка JPEG, PNG или WebP");
  await mkdir(coverRoot, { recursive: true });
  const fileName = `${name}${extension}`;
  await writeFile(path.join(coverRoot, fileName), Buffer.from(await file.arrayBuffer()));
  return fileName;
}

/** Обложка книги или фильма на странице стихии. Новая картинка заменяет прежнюю. */
export async function saveRecommendationCover(viewerId: string, input: { id: unknown; file: unknown }) {
  await assertStaff(viewerId);
  if (typeof input.id !== "string") throw new AppError("not_found", "Запись не найдена");
  const [row] = await db.select().from(elementRecommendation).where(eq(elementRecommendation.id, input.id)).limit(1);
  if (!row) throw new AppError("not_found", "Запись не найдена");
  const fileName = await writtenCover(input.file, `recommendation-${row.id}`);
  await db.update(elementRecommendation).set({ coverPath: fileName }).where(eq(elementRecommendation.id, row.id));
  if (row.coverPath && row.coverPath !== fileName) {
    const previous = coverFile(row.coverPath);
    if (previous) await rm(previous, { force: true });
  }
  return libraryCatalog();
}

/** Обложка книги в разделе «Книги». Новая картинка заменяет прежнюю. */
export async function saveBookCover(viewerId: string, input: { id: unknown; file: unknown }) {
  await assertStaff(viewerId);
  const book = typeof input.id === "string" ? await findLibraryBook(input.id) : null;
  if (!book) throw new AppError("not_found", "Книга не найдена");
  const fileName = await writtenCover(input.file, `book-${book.id}-${randomUUID()}`);
  let previous: string | null;
  try {
    previous = await db.transaction(async (tx) => {
      const match = eq(libraryBook.id, book.id);
      const [row] = await tx.select({ coverPath: libraryBook.coverPath }).from(libraryBook).where(match).for("update");
      if (!row) throw new AppError("not_found", "Книга не найдена");
      await tx.update(libraryBook).set({ coverPath: fileName }).where(match);
      return row.coverPath;
    });
  } catch (error) {
    await rm(path.join(coverRoot, fileName), { force: true }).catch(console.error);
    throw error;
  }
  const old = previous && coverFile(previous);
  if (old) await rm(old, { force: true }).catch(console.error);
  return libraryCatalog();
}

/** Файл обложки. Нет записи или файла – null. */
export async function readLibraryCover(kind: string, id: string): Promise<{ data: Buffer; type: string } | null> {
  const fileName =
    kind === "recommendation"
      ? (
          await db
            .select({ coverPath: elementRecommendation.coverPath })
            .from(elementRecommendation)
            .where(eq(elementRecommendation.id, id))
            .limit(1)
        )[0]?.coverPath
      : kind === "book"
        ? (await findLibraryBook(id))?.coverPath
        : null;
  if (!fileName) return null;
  const full = coverFile(fileName);
  if (!full) return null;
  try {
    const data = await readFile(full);
    return { data, type: imageType(fileName) };
  } catch {
    return null;
  }
}

export async function reorderLibraryPractices(viewerId: string, ids: unknown) {
  await assertStaff(viewerId);
  if (!Array.isArray(ids) || ids.length > 32767 || ids.some((id) => typeof id !== "string") ||
      !ids.includes("welcome") || new Set(ids).size !== ids.length) {
    throw new AppError("invalid_order", "Не удалось сохранить порядок практик");
  }
  await db.transaction(async (tx) => {
    await tx.execute(sql`lock table ${libraryPractice} in share row exclusive mode`);
    const rows = await tx.select({ id: libraryPractice.id }).from(libraryPractice);
    const currentIds = new Set(rows.map(({ id }) => id));
    if (ids.length !== rows.length + 1 || ids.some((id) => id !== "welcome" && !currentIds.has(id))) {
      throw new AppError("invalid_order", "Список практик изменился. Обновите страницу");
    }
    for (const [index, id] of ids.entries()) {
      if (id === "welcome") continue;
      await tx.update(libraryPractice).set({ position: index + 1 }).where(eq(libraryPractice.id, id));
    }
    // Пустая позиция оставляет приветствие последним и для новых практик.
    const position = ids.at(-1) === "welcome" ? null : ids.indexOf("welcome") + 1;
    await tx.insert(programVideo).values({ slot: "welcome", libraryPosition: position })
      .onConflictDoUpdate({ target: programVideo.slot, set: { libraryPosition: position } });
  });
  return libraryCatalog();
}

export async function saveLibraryPractice(
  viewerId: string,
  input: { id?: unknown; title?: unknown; body?: unknown; kind?: unknown; videoUrl?: unknown; image?: unknown; removeImage?: unknown },
) {
  await assertStaff(viewerId);
  const title = text(input.title);
  if (!title) throw new AppError("empty_title", "Напишите название");
  const kind = input.kind;
  if (kind !== "video" && kind !== "audio" && kind !== "text") {
    throw new AppError("invalid_kind", "Выберите видео, аудио или текст");
  }
  const body = text(input.body);
  if (kind === "text" && !body) throw new AppError("empty_body", "Напишите текст практики");
  const videoUrl = kind === "video" ? youTubeUrl(input.videoUrl) : null;
  let imagePath: string | null = null;
  if (kind === "text" && input.image instanceof File && input.image.size) {
    if (input.image.size > maxCoverBytes) throw new AppError("file_too_big", "Картинка больше 8 МБ");
    const extension = imageExtensions[input.image.type];
    if (!extension) throw new AppError("invalid_file", "Выберите JPEG, PNG или WebP");
    await mkdir(practiceImageRoot, { recursive: true });
    imagePath = `${randomUUID()}${extension}`;
    await writeFile(path.join(practiceImageRoot, imagePath), Buffer.from(await input.image.arrayBuffer()), { flag: "wx" });
  }

  let replaced: string | null;
  try {
    replaced = await db.transaction(async (tx) => {
      if (typeof input.id === "string") {
        const match = eq(libraryPractice.id, input.id);
        const [row] = await tx.select({ imagePath: libraryPractice.imagePath }).from(libraryPractice).where(match).for("update");
        if (!row) throw new AppError("not_found", "Практика не найдена");
        const nextImage = kind === "text" ? (imagePath ?? (input.removeImage === "1" ? null : row.imagePath)) : null;
        await tx.update(libraryPractice).set({ title, body, kind, videoUrl, imagePath: nextImage }).where(match);
        return nextImage !== row.imagePath ? row.imagePath : null;
      }
      await tx.execute(sql`lock table ${libraryPractice} in share row exclusive mode`);
      const [max] = await tx.select({ value: sql<number>`coalesce(max(${libraryPractice.position}), 0)` }).from(libraryPractice);
      await tx.insert(libraryPractice).values({ title, body, kind, videoUrl, imagePath, position: Number(max?.value ?? 0) + 1 });
      return null;
    });
  } catch (error) {
    await removePracticeImage(imagePath);
    throw error;
  }
  await removePracticeImage(replaced);
  return libraryCatalog();
}

function practiceImageFile(name: string | null) {
  return name && /^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(name) ? path.join(practiceImageRoot, name) : null;
}

async function removePracticeImage(name: string | null) {
  const file = practiceImageFile(name);
  if (file) await rm(file, { force: true }).catch(console.error);
}

export async function readPracticeImage(id: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return null;
  const [row] = await db.select({ image: libraryPractice.imagePath }).from(libraryPractice)
    .where(and(eq(libraryPractice.id, id), eq(libraryPractice.kind, "text")));
  const file = practiceImageFile(row?.image ?? null);
  if (!file) return null;
  const type = file.endsWith(".jpg") ? "image/jpeg" : file.endsWith(".png") ? "image/png" : "image/webp";
  try {
    return { type, data: await readFile(file) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function deleteLibraryPractice(viewerId: string, id: unknown) {
  await assertStaff(viewerId);
  if (typeof id !== "string" || id === "welcome") throw new AppError("not_found", "Эту запись удалить нельзя");
  const [row] = await db.delete(libraryPractice).where(eq(libraryPractice.id, id)).returning();
  await removePracticeImage(row?.imagePath ?? null);
  if (row?.audioPath) await rm(path.join(audioRoot, row.audioPath), { force: true });
  return libraryCatalog();
}

/** Приложить аудио к редкой практике. Видео-практике файл не нужен. */
export async function savePracticeAudio(viewerId: string, input: { id: unknown; file: unknown }) {
  await assertStaff(viewerId);
  if (typeof input.id !== "string") throw new AppError("not_found", "Практика не найдена");
  if (!(input.file instanceof File)) throw new AppError("empty_file", "Выберите аудио");
  if (input.file.size > maxAudioBytes) throw new AppError("file_too_big", "Аудио больше 30 МБ");
  const extension = audioExtensions[input.file.type];
  if (!extension) throw new AppError("invalid_file", "Нужен файл MP3, M4A или WAV");
  const [row] = await db.select().from(libraryPractice).where(eq(libraryPractice.id, input.id)).limit(1);
  if (!row || row.kind !== "audio") throw new AppError("invalid_kind", "Аудио прикладывается к аудиопрактике");
  await mkdir(audioRoot, { recursive: true });
  const fileName = `${randomUUID()}${extension}`;
  await writeFile(path.join(audioRoot, fileName), Buffer.from(await input.file.arrayBuffer()), { flag: "wx" });
  let previous: string | null;
  try {
    previous = await db.transaction(async tx => {
      const [current] = await tx.select({ audio: libraryPractice.audioPath }).from(libraryPractice)
        .where(and(eq(libraryPractice.id, row.id), eq(libraryPractice.kind, "audio"))).for("update");
      if (!current) throw new AppError("not_found", "Аудиопрактика не найдена");
      await tx.update(libraryPractice).set({ audioPath: fileName }).where(eq(libraryPractice.id, row.id));
      return current.audio;
    });
  } catch (error) {
    await rm(path.join(audioRoot, fileName), { force: true });
    throw error;
  }
  if (previous) await rm(path.join(audioRoot, previous), { force: true });
  return libraryCatalog();
}

export async function readPracticeAudio(id: string): Promise<{ data: Buffer; type: string } | null> {
  const [row] = await db.select().from(libraryPractice).where(eq(libraryPractice.id, id)).limit(1);
  if (!row?.audioPath) return null;
  const full = path.resolve(audioRoot, row.audioPath);
  if (full !== path.join(audioRoot, row.audioPath)) return null;
  try {
    const data = await readFile(full);
    const type = row.audioPath.endsWith(".wav")
      ? "audio/wav"
      : row.audioPath.endsWith(".webm")
        ? "audio/webm"
        : row.audioPath.endsWith(".m4a")
          ? "audio/mp4"
          : "audio/mpeg";
    return { data, type };
  } catch {
    return null;
  }
}
