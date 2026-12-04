import { contentEventStream } from "@/shared/api/content-events.server";
import { getCurrentUser } from "@/shared/auth/session";

export async function GET(request: Request) {
  if (!(await getCurrentUser())) return new Response(null, { status: 401 });

  return new Response(contentEventStream(request.signal), {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
