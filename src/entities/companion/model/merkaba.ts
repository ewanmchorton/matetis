/**
 * Кружок собирается по docs/avatar.md: задний слой, буква имени, передние рёбра.
 * Своя пара есть у Целителя и Лидера. У остальных типов – пара и цвет Целителя,
 * пока их файлы не положат в design/ava merkaba.
 */

export type MerkabaLook = { file: string; ink: string; glow: string };

const looks: Record<string, MerkabaLook> = {
  t1: { file: "healer", ink: "#432960", glow: "#FFF0F4" },
  t3: { file: "leader", ink: "#002868", glow: "#E8F4FF" },
};

const fallback = looks.t1;

/** Как выглядит кружок этого типа. Нет своей пары – меркаба Целителя. */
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
