import { getMyAccess } from "@/entities/access/server";
import { offlineWeek } from "@/entities/program/api/my-program.server";
import { withUser } from "@/shared/api/route-helpers";
import { AppError } from "@/shared/lib/app-error";

export async function GET() {
  return withUser(async user => {
    const { status } = await getMyAccess(user);
    if (status.kind !== "active") throw new AppError("no_access", "Нужен доступ к программе");
    return offlineWeek(user.id, status.until);
  });
}
