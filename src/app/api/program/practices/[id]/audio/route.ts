import { practiceAudioResponse } from "@/shared/api/practice-audio-response";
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
  return practiceAudioResponse(request, file);
}
