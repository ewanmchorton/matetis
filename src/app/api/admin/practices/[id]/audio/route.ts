import { saveProgramAudio } from "@/entities/program/api/practice-audio.server";
import { withContentUpdate } from "@/shared/api/route-helpers";
import { assertStaff } from "@/shared/auth/assert-admin";

export async function POST(request: Request, { params }: RouteContext<"/api/admin/practices/[id]/audio">) {
  const { id } = await params;
  return withContentUpdate(async (user) => {
    await assertStaff(user.id);
    return saveProgramAudio(user.id, id, (await request.formData()).get("file"));
  });
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/admin/practices/[id]/audio">) {
  const { id } = await params;
  return withContentUpdate((user) => saveProgramAudio(user.id, id, null, true));
}
