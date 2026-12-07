import { getDeliveredPhrase } from "@/entities/daily-phrase/server";
import { withPaidUser } from "@/shared/api/route-helpers";

export async function GET(request: Request) {
  const day = new URL(request.url).searchParams.get("day") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) {
    return Response.json({ message: "Некорректная дата" }, { status: 400 });
  }
  return withPaidUser((user) => getDeliveredPhrase(user.id, day));
}
