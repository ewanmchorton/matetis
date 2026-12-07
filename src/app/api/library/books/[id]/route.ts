import { readFile } from "node:fs/promises";
import path from "node:path";

import { hasAccess } from "@/entities/access/server";
import type { BookFormat } from "@/entities/library/model/readable-books";
import { findLibraryBook } from "@/entities/library/server";
import { getCurrentUser } from "@/shared/auth/session";

const mime: Record<BookFormat, string> = {
  pdf: "application/pdf",
  djvu: "image/vnd.djvu",
  epub: "application/epub+zip",
  fb2: "application/xml",
};

/** Отдаёт файл книги читалке. Только с доступом. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Нужно войти", { status: 401 });
  if (!(await hasAccess(user))) return new Response("Нужен доступ к программе", { status: 403 });
  const { id } = await params;
  const book = await findLibraryBook(id);
  if (!book) return new Response("Нет такой книги", { status: 404 });

  const root = path.resolve(process.cwd(), "private", "library-books");
  const full = path.resolve(root, book.fileName);
  if (full !== path.join(root, book.fileName)) return new Response("Нет такой книги", { status: 404 });

  try {
    const data = await readFile(full);
    return new Response(data, {
      headers: {
        "Content-Type": mime[book.format],
        "Content-Disposition": "attachment",
        "Content-Length": String(data.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Файл книги не найден на этом компьютере", { status: 404 });
  }
}
