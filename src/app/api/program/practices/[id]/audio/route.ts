import { practiceAudioResponse } from "@/shared/api/practice-audio-response";
import { offlineWeek } from "@/entities/program/api/my-program.server";
import { getMyAccess } from "@/entities/access/server";
import { practicesVisibleTo } from "@/entities/program/server";
import { readProgramAudio } from "@/entities/program/api/practice-audio.server";
import { getCurrentUser } from "@/shared/auth/session";

export async function GET(request: Request, { params }: RouteContext<"/api/program/practices/[id]/audio">) {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const { status } = await getMyAccess(user);
  if (status.kind !== "active" && status.kind !== "staff") return new Response(null, { status: 403 });
  const { id } = await params;
  const version = new URL(request.url).searchParams.get("v");
  const current = (await practicesVisibleTo(user.id)).find(item => item.id === id);
  if (!current && version && status.kind === "active") {
    const pack = await offlineWeek(user.id, status.until);
    const allowed = Object.values(pack.variants).some(options => options.some(day =>
      [...day.morning, ...day.evening].some(item => item.id === id && item.audioVersion === version)));
    if (!allowed) return new Response(null, { status: 404 });
  } else if (!current || (version && current.audioPath !== version)) {
    return new Response(null, { status: 404 });
  }
  const file = await readProgramAudio(id);
  if (!file) return new Response(null, { status: 404 });
  return practiceAudioResponse(request, file);
}
