import { and, desc, eq } from "drizzle-orm";

import { assertStaff } from "@/shared/auth/assert-admin";
import { db, practiceReminderText as reminders } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";

import { REMINDER_MAX_LENGTH, type ReminderPart } from "../model/reminder-content";

const fields = { id: reminders.id, text: reminders.text };

function parsePart(value: unknown): ReminderPart {
  if (value !== "morning" && value !== "evening") throw new AppError("invalid_part", "Выберите утро или вечер");
  return value;
}

function parseText(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) throw new AppError("empty_reminder", "Напишите текст уведомления");
  if (text.length > REMINDER_MAX_LENGTH) {
    throw new AppError("long_reminder", `Сократите текст до ${REMINDER_MAX_LENGTH} знаков`);
  }
  return text;
}

function notFound() {
  return new AppError("reminder_not_found", "Уведомление не найдено");
}

function matchReminder(part: unknown, id: unknown) {
  if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) throw notFound();
  return and(eq(reminders.part, parsePart(part)), eq(reminders.id, id));
}

export async function listReminders(viewerId: string, part: unknown) {
  await assertStaff(viewerId);
  return db.select(fields).from(reminders).where(eq(reminders.part, parsePart(part)))
    .orderBy(desc(reminders.createdAt), desc(reminders.id));
}

async function save(query: Promise<{ id: string; text: string }[]>) {
  try {
    const [row] = await query;
    if (!row) throw notFound();
    return row;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    if (cause && typeof cause === "object" && "constraint" in cause && cause.constraint === "practice_reminder_text_unique") {
      throw new AppError("duplicate_reminder", "Такой текст уже есть в этом списке");
    }
    throw error;
  }
}

export async function addReminder(viewerId: string, part: unknown, input: { text?: unknown }) {
  await assertStaff(viewerId);
  return save(db.insert(reminders).values({ part: parsePart(part), text: parseText(input.text) }).returning(fields));
}

export async function updateReminder(viewerId: string, part: unknown, input: { id?: unknown; text?: unknown }) {
  await assertStaff(viewerId);
  return save(db.update(reminders).set({ text: parseText(input.text) }).where(matchReminder(part, input.id)).returning(fields));
}

export async function deleteReminder(viewerId: string, part: unknown, id: unknown) {
  await assertStaff(viewerId);
  const [row] = await db.delete(reminders).where(matchReminder(part, id)).returning({ id: reminders.id });
  if (!row) throw notFound();
  return { ok: true };
}
