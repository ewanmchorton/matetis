export const strengthTitle = "Медитация на качество Силы";

export type StrengthExcerpt = { title: string; body: string };

export type StrengthMeditation = {
  weeks: number;
  qualities: Record<string, string>;
  excerpts: StrengthExcerpt[];
};

export type StrengthPlan = {
  revision: string | null;
  instructions: string;
  meditations: StrengthMeditation[];
};

export function emptyMeditation(): StrengthMeditation {
  return {
    weeks: 4,
    qualities: {},
    excerpts: Array.from({ length: 4 }, () => ({ title: "", body: "" })),
  };
}
