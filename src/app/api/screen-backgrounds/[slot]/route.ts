import { getCurrentUser } from "@/shared/auth/session";
import { readScreenBackground, screenBackgroundSlot } from "@/shared/lib/screen-backgrounds.server";

export async function GET(_request: Request, { params }: RouteContext<"/api/screen-backgrounds/[slot]">) {
  if (!(await getCurrentUser())) return new Response(null, { status: 401 });
  const { slot } = await params;
  let image;
  try {
    image = await readScreenBackground(screenBackgroundSlot(slot));
  } catch {
    return new Response(null, { status: 404 });
  }
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
