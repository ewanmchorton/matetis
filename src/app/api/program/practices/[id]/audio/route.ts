import { hasAccess } from "@/entities/access/server";
import { practicesVisibleTo } from "@/entities/program/server";
import { readProgramAudio } from "@/entities/program/api/practice-audio.server";
import { getCurrentUser } from "@/shared/auth/session";

export async function GET(request: Request, { params }: RouteContext<"/api/program/practices/[id]/audio">) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!(await hasAccess(user))) return new Response(null, { status: 403 });
  const { id } = await params;
  if (!(await practicesVisibleTo(user.id)).some((item) => item.id === id)) return new Response(null, { status: 404 });
  const file = await readProgramAudio(id);
  if (!file) return new Response(null, { status: 404 });
  const size = file.data.length;
  const headers = new Headers({
    "Content-Type": file.type,
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  });
  const range = request.headers.get("range");
  if (range) {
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
