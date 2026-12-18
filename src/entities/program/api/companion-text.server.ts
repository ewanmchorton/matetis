import { and, eq } from "drizzle-orm";

import {
  defaultCompanionText,
  isCompanionStage,
  type CompanionEntry,
  type CompanionStage,
  type CompanionText,
} from "@/entities/companion";
import { getElements, type ElementId } from "@/entities/element";
import { assertStaff } from "@/shared/auth/assert-admin";
import { companionText, db } from "@/shared/db";
import { AppError } from "@/shared/lib/app-error";

const stages = [1, 2, 3, 4, 5, 6] as const;

function matches(element: ElementId, stage: CompanionStage) {
  return and(eq(companionText.element, element), eq(companionText.stage, stage));
}

/** До первой правки экран использует общий текст из приложения. */
export async function getCompanionText(element: ElementId, stage: CompanionStage): Promise<CompanionText | undefined> {
  const [copy] = await db.select({ title: companionText.title, text: companionText.text })
    .from(companionText).where(matches(element, stage));
  return copy;
}

export async function listCompanionTexts(viewerId: string): Promise<CompanionEntry[]> {
  await assertStaff(viewerId);
  const rows = await db.select().from(companionText);
  return getElements().flatMap(({ id: element }) =>
    stages.map((stage) => {
      const row = rows.find((item) => item.element === element && item.stage === stage);
      const { title, text } = row ?? defaultCompanionText(stage);
      return { element, stage, title, text };
    }),
  );
}

export async function saveCompanionText(viewerId: string, input: Record<string, unknown>): Promise<CompanionEntry> {
  await assertStaff(viewerId);
  const element = getElements().find(({ id }) => id === input.element)?.id;
  const stage = input.stage;
  if (!element || !isCompanionStage(stage)) {
    throw new AppError("invalid_screen", "Выберите стихию и состояние спутника.");
  }
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!title || !text) throw new AppError("empty_copy", "Заполните заголовок и текст.");

  const entry = { element, stage, title, text };
  const original = defaultCompanionText(stage);
  if (title === original.title && text === original.text) {
    await db.delete(companionText).where(matches(element, stage));
  } else {
    await db.insert(companionText).values(entry).onConflictDoUpdate({
      target: [companionText.element, companionText.stage],
      set: { title, text },
    });
  }
  return entry;
}
