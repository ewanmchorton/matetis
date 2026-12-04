import { hasAccess } from "@/entities/access/server";
import { readPracticeImage } from "@/entities/library/api/library-content.server";
import { getCurrentUser } from "@/shared/auth/session";

export async function GET(_request: Request, { params }: RouteContext<"/api/library/practice-image/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!(await hasAccess(user))) return new Response(null, { status: 403 });
  const image = await readPracticeImage((await params).id);
  if (!image) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.type,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
