import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { screenBackgrounds, type ScreenBackgroundSlot } from "@/shared/config/screen-backgrounds";

import { AppError } from "./app-error";
import { optimizeBackground } from "./optimize-background.server";

const directory = path.resolve("private/screen-backgrounds");

export function screenBackgroundSlot(value: unknown): ScreenBackgroundSlot {
  if (typeof value !== "string" || !Object.hasOwn(screenBackgrounds, value)) {
    throw new AppError("unknown_screen", "Выберите экран");
  }
  return value as ScreenBackgroundSlot;
}

const fileFor = (slot: ScreenBackgroundSlot) => path.join(directory, `${slot}.webp`);

async function backgroundUrl(slot: ScreenBackgroundSlot) {
  const file = await stat(fileFor(slot)).catch(() => null);
  return file ? `/api/screen-backgrounds/${slot}?v=${file.mtimeMs}` : screenBackgrounds[slot].bundled;
}

export async function screenBackgroundUrls() {
  const [profile, together] = await Promise.all([backgroundUrl("profile"), backgroundUrl("together")]);
  return { profile, together };
}

export async function saveScreenBackground(slot: ScreenBackgroundSlot, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) throw new AppError("missing_image", "Выберите картинку");
  if (file.size > 8 * 1024 * 1024) throw new AppError("image_too_big", "Картинка больше 8 МБ");
  const source = Buffer.from(await file.arrayBuffer());
  const image = await optimizeBackground(source).catch(() => {
    throw new AppError("invalid_image", "Не удалось открыть картинку JPEG, PNG или WebP");
  });

  await mkdir(directory, { recursive: true });
  const temporary = path.join(directory, randomUUID());
  try {
    await writeFile(temporary, image);
    await rename(temporary, fileFor(slot));
  } finally {
    await rm(temporary, { force: true });
  }
  return screenBackgroundUrls();
}

export function readScreenBackground(slot: ScreenBackgroundSlot) {
  return readFile(fileFor(slot)).catch(() => null);
}
