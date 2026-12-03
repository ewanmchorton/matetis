/** Данные в том виде, в каком их получил бы браузер из ответа API: даты – строками. */
export function asJson<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
