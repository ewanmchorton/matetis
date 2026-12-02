/**
 * Можно ли ещё прислать напоминание в этот час по часам телефона.
 * С часа, на который оно назначено, и до конца промежутка уведомлений.
 * Если час назначения совпадает с границей «до» (сам он уже вне промежутка), остаётся только этот час.
 * Полночь (час 0) – только нулевой час: иначе вечер ушёл бы с самого утра.
 */
export function reminderStillDue(hour: number, slot: number, toHour: number): boolean {
  if (slot === 0) return hour === 0;
  const until = slot >= toHour ? slot + 1 : toHour;
  return hour >= slot && hour < until;
}
