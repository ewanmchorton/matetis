import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { screenBackgrounds, type ScreenBackgroundSlot } from "@/shared/config/screen-backgrounds";

import { AppError } from "@/shared/lib/app-error";
import { optimizeBackground } from "@/shared/lib/optimize-background.server";

import type { ElementId } from "../model/types";
import { getElements } from "./element-api";
import { currentElementPictures, firstPracticeBackground } from "./element-images.server";

const directory = path.resolve("private/screen-backgrounds");

export function screenBackgroundSlot(value: unknown): ScreenBackgroundSlot {
  if (typeof value !== "string" || !Object.hasOwn(screenBackgrounds, value)) {
    throw new AppError("unknown_screen", "Выберите экран");
  }
  return value as ScreenBackgroundSlot;
}

export function screenBackgroundElement(value: unknown): ElementId {
  const match = getElements().find(({ id }) => id === value);
  if (!match) throw new AppError("unknown_element", "Выберите стихию");
  return match.id;
}

const fileFor = (element: ElementId, slot: ScreenBackgroundSlot) => path.join(directory, `${element}-${slot}.webp`);
// Ранее загруженные общие картинки сохраняются за Водой, которая была активна при выпуске слотов.
const legacyFile = (slot: ScreenBackgroundSlot) => path.join(directory, `${slot}.webp`);

async function backgroundUrl(element: ElementId, slot: ScreenBackgroundSlot) {
  const file = await stat(fileFor(element, slot)).catch(() => null);
  const legacy = !file && element === "water" ? await stat(legacyFile(slot)).catch(() => null) : null;
  const version = file?.mtimeMs ?? (legacy ? `old-${legacy.mtimeMs}` : null);
  if (version !== null) return `/api/screen-backgrounds/${element}-${slot}?v=${version}`;
  return null;
}

export async function screenBackgroundUrls(element: ElementId) {
  const [profile, together] = await Promise.all([backgroundUrl(element, "profile"), backgroundUrl(element, "together")]);
  return { profile, together };
}

export async function currentTabBackgrounds() {
  const pictures = await currentElementPictures();
  const images = await screenBackgroundUrls(pictures.elementId);
  if (images.profile && images.together) return images;

  const first = pictures.practice[0]?.url ?? await firstPracticeBackground();
  return {
    profile: images.profile ?? first,
    together: images.together ?? pictures.practice[1]?.url ?? first,
  };
}

export async function saveScreenBackground(element: ElementId, slot: ScreenBackgroundSlot, file: FormDataEntryValue | null) {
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
    await rename(temporary, fileFor(element, slot));
  } finally {
    await rm(temporary, { force: true });
  }
  return screenBackgroundUrls(element);
}

export async function readScreenBackground(key: string) {
  const [element, slot, extra] = key.split("-");
  if (!slot) return readFile(legacyFile(screenBackgroundSlot(element))).catch(() => null);
  if (extra !== undefined) return null;
  const elementId = screenBackgroundElement(element);
  const screen = screenBackgroundSlot(slot);
  const image = await readFile(fileFor(elementId, screen)).catch(() => null);
  return image ?? (elementId === "water" ? await readFile(legacyFile(screen)).catch(() => null) : null);
}
