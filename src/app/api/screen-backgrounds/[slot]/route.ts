import { getCurrentUser } from "@/shared/auth/session";
import { readScreenBackground } from "@/entities/element/server";

export async function GET(request: Request, { params }: RouteContext<"/api/screen-backgrounds/[slot]">) {
  if (!(await getCurrentUser())) return new Response(null, { status: 401 });
  const { slot } = await params;
  let image;
  try {
    image = await readScreenBackground(slot);
  } catch {
    return new Response(null, { status: 404 });
  }
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": new URL(request.url).searchParams.has("v") ? "private, max-age=2592000, immutable" : "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
