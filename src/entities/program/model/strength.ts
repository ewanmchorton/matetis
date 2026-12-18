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
