import { formatLabel, type ReadableBook } from "@/entities/library/model/readable-books";
import { bundledBackgroundPath } from "@/shared/config/screen-backgrounds";
import { appPath } from "@/shared/config/app-path";
import { isStaticPrototype } from "@/shared/config/env";

export const offlineBooksPath = appPath("/offline-books/");
const SHELL_CACHE = "matetis-offline-reader-v1";
const BOOK_CACHE = "matetis-offline-books-v1";

function bookKey(id: string) {
  return appPath(`/offline-books/files/${encodeURIComponent(id)}`);
}

export async function savedBook(id: string) {
  if (!("caches" in window)) return undefined;
  return (await caches.open(BOOK_CACHE)).match(bookKey(id));
}

export async function savedBooks(): Promise<ReadableBook[]> {
  if (!("caches" in window)) return [];
  const cache = await caches.open(BOOK_CACHE);
  const scope = appPath("/offline-books/files/");
  const books = await Promise.all((await cache.keys()).map(async (key) => {
    if (!new URL(key.url).pathname.startsWith(scope)) return null;
    const response = await cache.match(key);
    const metadata = response?.headers.get("X-Matetis-Book");
    if (!metadata) return null;
    try {
      const book = JSON.parse(decodeURIComponent(metadata)) as ReadableBook;
      if (typeof book.id !== "string" || bookKey(book.id) !== new URL(key.url).pathname ||
          typeof book.title !== "string" || typeof book.author !== "string" ||
          !Object.hasOwn(formatLabel, book.format)) return null;
      return book;
    } catch {
      return null;
    }
  }));
  return books.filter((book) => book !== null);
}

export async function removeBook(id: string) {
  await (await caches.open(BOOK_CACHE)).delete(bookKey(id));
}

export async function saveBook(book: ReadableBook, data: ArrayBuffer) {
  if (!navigator.serviceWorker || !("caches" in window)) {
    throw new Error("Браузер не поддерживает сохранение книг.");
  }
  const registration = await navigator.serviceWorker.getRegistration(offlineBooksPath);
  if (!registration?.active) throw new Error("Офлайн-чтение ещё готовится. Попробуйте снова.");

  const page = await fetch(isStaticPrototype ? offlineBooksPath : offlineBooksPath.slice(0, -1));
  if (!page.ok) throw new Error("Не удалось подготовить экран чтения.");
  const document = new DOMParser().parseFromString(await page.clone().text(), "text/html");
  const assets = [...document.querySelectorAll("script[src], link[rel=stylesheet], link[rel=preload]")]
    .map((node) => node.getAttribute("src") ?? node.getAttribute("href") ?? "")
    .filter((url) => url.startsWith(appPath("/_next/static/")));

  if (book.format === "pdf") {
    // Загружаем отдельный модуль PDF заранее, чтобы первое чтение скана работало без сети.
    await import("pdfjs-dist");
    assets.push(
      ...performance.getEntriesByType("resource").map((entry) => new URL(entry.name))
        .filter((url) => url.origin === location.origin && url.pathname.startsWith(appPath("/_next/static/")))
        .map((url) => url.href),
      ...["/vendor/pdf.worker.min.mjs", "/vendor/pdfjs/jbig2.wasm", "/vendor/pdfjs/openjpeg.wasm", "/vendor/pdfjs/qcms_bg.wasm"].map((url) => appPath(url)),
    );
  }
  if (book.format === "djvu") assets.push(appPath("/vendor/djvu.js"));

  assets.push(appPath(bundledBackgroundPath("11_books")));

  const shell = await caches.open(SHELL_CACHE);
  const urls = [...new Set(assets.map((url) => new URL(url, location.origin).href))];
  await shell.addAll(urls);
  await shell.put(offlineBooksPath, new Response(page.body, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  }));
  await (await caches.open(BOOK_CACHE)).put(bookKey(book.id), new Response(data, {
    headers: { "X-Matetis-Book": encodeURIComponent(JSON.stringify({
      id: book.id, title: book.title, author: book.author, format: book.format,
    })) },
  }));
}
