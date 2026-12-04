// Картинки стихий: загрузка в админке и адреса для экранов программы.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { and, asc, eq, sql } from "drizzle-orm";
import sharp from "sharp";

import { assertStaff } from "@/shared/auth/assert-admin";
import { db, elementImage } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";

import { getCurrentSeason } from "./element-calendar.server";

const elementIds = ["wood", "fire", "earth", "metal", "water"] as const;
type ElementId = (typeof elementIds)[number];
type ImageKind = (typeof elementImage.$inferSelect)["kind"];

const root = path.resolve(process.cwd(), "private", "element-images");
const maxBytes = 8 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const imageFormats = new Set(["jpeg", "png", "webp"]);
const optimizedSuffix = ".screen.webp";

async function optimizeBackground(bytes: Buffer): Promise<Buffer> {
  const image = sharp(bytes, { limitInputPixels: 40_000_000 });
  const { format } = await image.metadata();
  if (!format || !imageFormats.has(format)) throw new Error("Unsupported image format");
  return image.autoOrient()
    .resize({ width: 780, height: 1800, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}


export type ElementImageFile = { id: string; url: string; position: number };

export type ElementPictures = {
  elementId: ElementId;
  /** Фон главного экрана программы. */
  main: ElementImageFile | null;
  element: ElementImageFile | null;
  /** Несколько картинок экранов практик, по порядку. */
  practice: ElementImageFile[];
};

function imageUrl(id: string) {
  return `/api/element-image/${id}`;
}

function asElement(value: unknown): ElementId {
  const id = elementIds.find((item) => item === value);
  if (!id) throw new AppError("invalid_element", "Выберите стихию");
  return id;
}

function toFile(row: { id: string; position: number }): ElementImageFile {
  return { id: row.id, url: imageUrl(row.id), position: row.position };
}

async function picturesFor(elementId: ElementId): Promise<ElementPictures> {
  const rows = await db
    .select()
    .from(elementImage)
    .where(eq(elementImage.elementId, elementId))
    .orderBy(asc(elementImage.position), asc(elementImage.createdAt));
  const main = rows.find((row) => row.kind === "main");
  const element = rows.find((row) => row.kind === "element");
  return {
    elementId,
    main: main ? toFile(main) : null,
    element: element ? toFile(element) : null,
    practice: rows.filter((row) => row.kind === "practice").map(toFile),
  };
}

/** Картинки всех стихий для админки. */
export async function listElementPicturesForStaff(viewerId: string): Promise<ElementPictures[]> {
  await assertStaff(viewerId);
  return Promise.all(elementIds.map((elementId) => picturesFor(elementId)));
}

/** Картинки стихии, которая идёт сейчас. Для экранов программы. */
export async function currentElementPictures(now = new Date()): Promise<ElementPictures> {
  const season = await getCurrentSeason(now);
  return picturesFor(season.elementId);
}

/** Прочитать файл картинки. Нет записи или файла – null. */
export async function readElementImage(id: string): Promise<{ data: Buffer; type: string } | null> {
  const [row] = await db.select().from(elementImage).where(eq(elementImage.id, id)).limit(1);
  if (!row) return null;
  const full = path.resolve(root, row.fileName);
  if (full !== path.join(root, row.fileName)) return null;
  try {
    if (row.fileName.endsWith(optimizedSuffix)) {
      return { data: await readFile(full), type: "image/webp" };
    }
    const cachedPath = full + optimizedSuffix;
    const cached = await readFile(cachedPath).catch(() => null);
    if (cached) return { data: cached, type: "image/webp" };

    const original = await readFile(full);
    try {
      const data = await optimizeBackground(original);
      // Сначала пишем временный файл, чтобы другой запрос не прочитал неполную картинку.
      const temporaryPath = cachedPath + "." + randomUUID();
      try {
        await writeFile(temporaryPath, data);
        await rename(temporaryPath, cachedPath);
      } catch (error) {
        console.error("Не удалось сохранить облегчённую копию фона стихии", error);
        await rm(temporaryPath, { force: true }).catch(() => undefined);
      }
      return { data, type: "image/webp" };
    } catch {
      const type = row.fileName.endsWith(".png") ? "image/png" : row.fileName.endsWith(".webp") ? "image/webp" : "image/jpeg";
      return { data: original, type };
    }
  } catch {
    return null;
  }
}

/** Загрузить картинку стихии. Фон главной или стихии заменяет прежний. Экраны практик добавляются в конец. */
export async function saveElementImage(viewerId: string, input: { elementId: unknown; kind: unknown; file: unknown }) {
  await assertStaff(viewerId);
  const elementId = asElement(input.elementId);
  const kind: ImageKind | null = input.kind === "main" || input.kind === "element" || input.kind === "practice" ? input.kind : null;
  if (!kind) throw new AppError("invalid_kind", "Выберите, какая это картинка");
  if (!(input.file instanceof File) || input.file.size === 0) throw new AppError("empty_file", "Выберите картинку");
  if (input.file.size > maxBytes) throw new AppError("file_too_big", "Картинка больше 8 МБ");
  if (!imageTypes.has(input.file.type)) throw new AppError("invalid_file", "Нужна картинка JPEG, PNG или WebP");

  const inputBytes = Buffer.from(await input.file.arrayBuffer());
  let bytes: Buffer;
  try {
    bytes = await optimizeBackground(inputBytes);
  } catch {
    throw new AppError("invalid_image", "Не удалось открыть картинку. Выберите JPEG, PNG или WebP до 40 мегапикселей.");
  }
  const id = randomUUID();
  const fileName = `${id}${optimizedSuffix}`;
  const filePath = path.join(root, fileName);
  try {
    await mkdir(root, { recursive: true });
    await writeFile(filePath, bytes);
  } catch (error) {
    console.error("Не удалось записать фон стихии", error);
    await removeImageFile(fileName);
    throw new AppError("image_write_failed", "Не удалось сохранить картинку на сервере. Попробуйте ещё раз.");
  }

  let replaced: { fileName: string }[];
  try {
    replaced = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`element-image:${elementId}`}))`);
      const sameKind = and(eq(elementImage.elementId, elementId), eq(elementImage.kind, kind));
      if (kind === "practice") {
        const [last] = await tx.select({ position: sql<number>`coalesce(max(${elementImage.position}), 0)` })
          .from(elementImage).where(sameKind);
        await tx.insert(elementImage).values({ id, elementId, kind, position: Number(last.position) + 1, fileName });
        return [];
      }
      const previous = await tx.delete(elementImage).where(sameKind).returning({ fileName: elementImage.fileName });
      await tx.insert(elementImage).values({ id, elementId, kind, fileName });
      return previous;
    });
  } catch (error) {
    await removeImageFile(fileName);
    throw error;
  }
  await Promise.all(replaced.map((row) => removeImageFile(row.fileName)));
  return picturesFor(elementId);
}

async function removeImageFile(fileName: string) {
  try {
    await rm(path.join(root, fileName), { force: true });
    if (!fileName.endsWith(optimizedSuffix)) {
      await rm(path.join(root, fileName + optimizedSuffix), { force: true });
    }
  } catch (error) {
    console.error("Не удалось удалить файл фона стихии", error);
  }
}

/** Удалить картинку. */
export async function deleteElementImage(viewerId: string, id: unknown) {
  await assertStaff(viewerId);
  if (typeof id !== "string") throw new AppError("not_found", "Картинка не найдена");
  const [row] = await db.delete(elementImage).where(eq(elementImage.id, id)).returning();
  if (row) await removeImageFile(row.fileName);
  return { ok: true };
}

/** Новый порядок картинок экранов практик одной стихии. */
export async function reorderPracticeImages(viewerId: string, elementId: unknown, ids: unknown) {
  await assertStaff(viewerId);
  const element = asElement(elementId);
  if (!Array.isArray(ids) || ids.some((item) => typeof item !== "string")) {
    throw new AppError("invalid_order", "Не получилось сохранить порядок");
  }
  const rows = await db
    .select()
    .from(elementImage)
    .where(and(eq(elementImage.elementId, element), eq(elementImage.kind, "practice")));
  const known = new Set(rows.map((row) => row.id));
  if (ids.length !== rows.length || new Set(ids).size !== rows.length || ids.some((item) => !known.has(item))) {
    throw new AppError("invalid_order", "Не получилось сохранить порядок");
  }
  await db.transaction(async (tx) => {
    for (let index = 0; index < ids.length; index += 1) {
      await tx.update(elementImage).set({ position: index + 1 }).where(eq(elementImage.id, ids[index] as string));
    }
  });
  return picturesFor(element);
}
