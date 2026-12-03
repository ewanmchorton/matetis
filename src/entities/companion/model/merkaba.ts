/**
 * Кружок собирается по docs/avatar.md: задний слой, буква имени, передние рёбра.
 * Картинки – scripts/build-merkaba.mts из design/ava merkaba. Превью в приложение не входит:
 * с него снят только цвет буквы.
 * Нет типа (тест ещё не пройден) – меркаба Целителя.
 */

export type MerkabaLook = { file: string; ink: string; glow: string };

const looks: Record<string, MerkabaLook> = {
  t1: { file: "healer", ink: "#53396D", glow: "#F5EDF9" },
  t2: { file: "idealist", ink: "#0D2757", glow: "#F1F2F5" },
  t3: { file: "leader", ink: "#032D6E", glow: "#E5F0FB" },
  t4: { file: "pragmatic", ink: "#0D2757", glow: "#F4F0E4" },
  t5: { file: "thinker", ink: "#0D2D63", glow: "#F7F1F1" },
  t6: { file: "achiever", ink: "#0D2554", glow: "#FBE3D2" },
  t7: { file: "radikal", ink: "#0C2655", glow: "#F7E4D0" },
  // В папке файл назван perfictionist.
  t8: { file: "perfictionist", ink: "#0C2657", glow: "#EBE6F8" },
  t9: { file: "helper", ink: "#0D2757", glow: "#F2F3F1" },
  t10: { file: "skeptik", ink: "#0D2555", glow: "#FBDEDE" },
  t11: { file: "samurai", ink: "#0D2756", glow: "#EDECEA" },
  t12: { file: "osnova", ink: "#3F2146", glow: "#EBEDF0" },
};

const fallback = looks.t1;

/** Как выглядит кружок этого типа. Типа нет – меркаба Целителя. */
export function merkabaLook(typeId: string | null | undefined): MerkabaLook {
  return (typeId && looks[typeId]) || fallback;
}

const wideLetters = new Set(["Ж", "Ш", "Щ", "Ю", "Ы"]);

/** Первая буква имени для центра кристалла. Имени нет – буквы нет. */
export function avatarLetter(name: string): { letter: string; wide: boolean } | null {
  const letter = name.trim().charAt(0).toLocaleUpperCase("ru");
  if (!letter) return null;
  return { letter, wide: wideLetters.has(letter) };
}
