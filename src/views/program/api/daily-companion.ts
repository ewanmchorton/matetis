import type { CompanionScreen } from "@/entities/companion";
import type { MyProgram } from "@/entities/program/server";
import { request } from "@/shared/api/request";
import { readSnapshot, writeSnapshot } from "@/shared/lib/member-snapshots";

type Day = Pick<MyProgram, "userId" | "today"> & { season: Pick<MyProgram["season"], "elementId"> };
type Saved = { status: "ready"; day: string; element: string; screen: CompanionScreen | null };

export function rememberCompanion(program: Day, screen: CompanionScreen | null) {
  const saved: Saved = { status: "ready", day: program.today, element: program.season.elementId, screen };
  writeSnapshot(program.userId, "companion", saved);
}

// Дата из программы учитывает часовой пояс участника. Ответ «показывать нечего»
// тоже сохраняем. Непросмотренный экран остаётся до подтверждения «Дальше».
export async function dailyCompanion(program: Day, signal?: AbortSignal) {
  const saved = readSnapshot<Saved>(program.userId, "companion");
  const current = saved?.day === program.today && saved.element === program.season.elementId;
  if (current && (!saved.screen || saved.screen.kind === "intro")) return saved.screen;
  // Пока экран не подтверждён, его текст мог измениться в админке.
  try {
    const { screen } = await request<{ screen: CompanionScreen | null }>("/api/program/companion", { signal });
    if (!signal?.aborted) rememberCompanion(program, screen);
    return screen;
  } catch (error) {
    if (current && !signal?.aborted && error instanceof TypeError) return saved.screen;
    throw error;
  }
}
