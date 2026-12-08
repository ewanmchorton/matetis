// PUT оставляет один повтор, POST завершает автоматические показы.
import { deferWelcomeVideo, markWelcomeVideoSeen } from "@/entities/program/server";
import { withPaidUser } from "@/shared/api/route-helpers";

export async function PUT() {
  return withPaidUser((user) => deferWelcomeVideo(user.id));
}

export async function POST() {
  return withPaidUser((user) => markWelcomeVideoSeen(user.id));
}
