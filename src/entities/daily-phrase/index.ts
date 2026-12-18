export { DEFAULT_TIME_ZONE, localDay, localHour, localHourToMoment } from "./model/zoned-time";

/** Фраза дня, как её получает админка (GET /api/admin/phrases). */
export type DailyPhraseDto = {
  id: string;
  text: string;
  /** Поле для совместимости. Общий список возвращает пустой массив. */
  typeIds: string[];
  createdAt: string;
};

/** Сколько знаков помещается в уведомление. Та же граница проверяется на сервере. */
export const PHRASE_MAX_LENGTH = 300;

export function phraseFields(text: string) {
  const line = text.lastIndexOf("\n");
  if (line > 0) return { text: text.slice(0, line).trim(), author: text.slice(line + 1).trim() };
  const old = /^(.*?)\s+\(([^()]+)\)$/.exec(text);
  return old ? { text: old[1], author: old[2] } : { text, author: "" };
}
