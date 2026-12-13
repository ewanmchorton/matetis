/** Сравниваем только начало, сохраняя абзацы и пробелы остального текста. */
export function partBody(title: string, body: string) {
  const words = title.match(/\S+/g);
  if (!words) return body;

  const opening = body.matchAll(/\S+/g);
  const lastWord = words.pop();
  for (const word of words) {
    if (opening.next().value?.[0] !== word) return body;
  }

  const match = opening.next().value;
  if (!match) return body;
  const last = match[0];
  if (last !== lastWord && last.replace(/[.!?…]+$/, "") !== lastWord) return body;

  // Короткое название может совпасть лишь с несколькими словами первого предложения.
  const rest = body.slice(match.index + last.length);
  if (!/[.!?…][»”"]?$/.test(last) && !/^\s*\n/.test(rest) && rest.trim()) return body;
  return rest.trimStart();
}
