// Месяцы статистики – по Минску. У Минска нет перехода на летнее время, всегда UTC+3.

const MINSK_OFFSET_MS = 3 * 60 * 60 * 1000;

const shortMonths = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

/** «2026-02» для момента по минскому времени. */
export function minskMonthKey(date: Date): string {
  const shifted = new Date(date.getTime() + MINSK_OFFSET_MS);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${month}`;
}

/** Последние count месяцев, включая текущий, от старого к новому. */
export function recentMinskMonths(now: Date, count: number): string[] {
  const shifted = new Date(now.getTime() + MINSK_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const keys: string[] = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(Date.UTC(year, month - index, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

/** Период графика: декабрь 2026 – ноябрь 2027 включительно. */
export function accessStatsMonths(): string[] {
  return recentMinskMonths(new Date("2027-11-01T00:00:00Z"), 12);
}

/** Короткая подпись месяца. Год – у первого столбца и у января, чтобы два года не сливались. */
export function monthLabel(key: string, first: boolean): string {
  const [year, month] = key.split("-");
  const name = shortMonths[Number(month) - 1] ?? key;
  if (first || month === "01") return `${name} ${year.slice(2)}`;
  return name;
}
