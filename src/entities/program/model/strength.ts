export const strengthTitle = "Медитация на качество персональной силы";
// По прежнему названию находим уже заполненную практику в базе.
export const legacyStrengthTitle = "Медитация на качество Силы";

export type StrengthExcerpt = { title: string; body: string };

export type StrengthWeek = {
  qualities: Record<string, string>;
  excerpt: StrengthExcerpt;
};

export type StrengthPlan = {
  revision: string | null;
  instructions: string;
  weeks: StrengthWeek[];
};

export function emptyStrengthWeek(): StrengthWeek {
  return { qualities: {}, excerpt: { title: "", body: "" } };
}

/** До третьего дня галочка действует только сегодня, затем до воскресенья включительно. */
export function strengthProgress(today: string, dates: string[]) {
  const strengthDays = [...new Set(dates.filter(day => day <= today))].sort();
  const last = strengthDays.at(-1);
  return { strengthDays, doneOn: last && (last === today || strengthDays.length >= 3) ? last : null };
}
