import { createHash } from "node:crypto";

/** Обе записи проверяют права до вызова. Сильный ETag позволяет переиспользовать и диапазоны аудио. */
export function practiceAudioResponse(request: Request, file: { type: string; data: Buffer }) {
  const size = file.data.length;
  const etag = '"' + createHash("sha256").update(file.data).digest("base64url") + '"';
  const headers = new Headers({
    "Content-Type": file.type,
    "Cache-Control": "private, no-cache, must-revalidate",
    "Vary": "Cookie",
    "ETag": etag,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  });
  const matches = request.headers.get("if-none-match")?.split(",").some(value =>
    value.trim() === "*" || value.trim().replace(/^W\//, "") === etag,
  );
  if (matches) return new Response(null, { status: 304, headers });

  const range = request.headers.get("range");
  const ifRange = request.headers.get("if-range");
  if (range && (!ifRange || ifRange === etag)) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
    const end = match?.[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (!match || !Number.isSafeInteger(start) || end < start || start >= size) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(new Uint8Array(file.data.subarray(start, end + 1)), { status: 206, headers });
  }
  headers.set("Content-Length", String(size));
  return new Response(new Uint8Array(file.data), { headers });
}
