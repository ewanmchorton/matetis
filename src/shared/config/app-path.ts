/** Адрес для браузера. Для Link, router и redirect Next добавляет префикс сам. */
export function appPath(path: string, base = process.env.NEXT_PUBLIC_BASE_PATH ?? ""): string {
  if (!base || !path.startsWith("/") || path.startsWith("//")) return path;
  const pathname = path.split(/[?#]/, 1)[0];
  return pathname === base || pathname.startsWith(`${base}/`) ? path : `${base}${path}`;
}
