import { createHash } from "node:crypto";

/** Вызывается после проверки доступа. Неизменившуюся иллюстрацию телефон берёт из своей копии. */
export function privateImageResponse(request: Request, image: { data: Buffer; type: string }) {
  const etag = '"' + createHash("sha256").update(image.data).digest("hex") + '"';
  const headers = new Headers({
    "Cache-Control": "private, no-cache, must-revalidate",
    "Vary": "Cookie",
    "ETag": etag,
    "Content-Type": image.type,
    "X-Content-Type-Options": "nosniff",
  });
  const matches = request.headers.get("if-none-match")?.split(",").some(value => {
    const tag = value.trim();
    return tag === "*" || tag.replace(/^W\//, "") === etag;
  });
  if (matches) return new Response(null, { status: 304, headers });
  headers.set("Content-Length", String(image.data.byteLength));
  return new Response(new Uint8Array(image.data), { headers });
}
