import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { and, eq } from "drizzle-orm";

import { assertStaff } from "@/shared/auth/assert-admin";
import { db, practice } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";

const root = path.resolve("private/program-audio");
const formats = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  webm: "audio/webm",
} as const;

export async function saveProgramAudio(viewerId: string, id: string, file: FormDataEntryValue | null, remove = false) {
  await assertStaff(viewerId);
  let name: string | null = null;
  if (!remove) {
    if (!(file instanceof File) || !file.size) throw new AppError("invalid_file", "Выберите аудиофайл");
    if (file.size > 30 * 1024 * 1024) throw new AppError("file_too_big", "Аудиофайл больше 30 МБ");
    const extension = (Object.keys(formats) as (keyof typeof formats)[]).find((key) => formats[key] === file.type)
      ?? (file.type === "audio/x-m4a" ? "m4a" : undefined);
    if (!extension) throw new AppError("invalid_file", "Выберите MP3, M4A, WAV или WebM");
    await mkdir(root, { recursive: true });
    name = `${randomUUID()}.${extension}`;
    await writeFile(path.join(root, name), Buffer.from(await file.arrayBuffer()), { flag: "wx" });
  }
  let previous: string | null;
  try {
    previous = await db.transaction(async (tx) => {
      const match = and(eq(practice.id, id), eq(practice.frequency, "daily"));
      const [row] = await tx.select({ audio: practice.audioPath }).from(practice).where(match).for("update");
      if (!row) throw new AppError("not_found", "Ежедневная практика не найдена");
      await tx.update(practice).set({ audioPath: name }).where(match);
      return row.audio;
    });
  } catch (error) {
    if (name) await cleanup(name);
    throw error;
  }
  if (previous) await cleanup(previous);
  return { audioPath: name };
}

function isManagedFile(name: string) {
  return /^[a-f0-9-]{36}\.(mp3|m4a|wav|webm)$/.test(name);
}

async function cleanup(name: string) {
  if (isManagedFile(name)) await rm(path.join(root, name), { force: true }).catch(console.error);
}

export async function readProgramAudio(id: string) {
  const [row] = await db.select({ audio: practice.audioPath }).from(practice)
    .where(and(eq(practice.id, id), eq(practice.frequency, "daily")));
  if (!row?.audio || !isManagedFile(row.audio)) return null;
  const type = formats[path.extname(row.audio).slice(1) as keyof typeof formats];
  try {
    return { data: await readFile(path.join(root, row.audio)), type };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
