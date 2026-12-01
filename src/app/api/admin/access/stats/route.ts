// Помесячно: сколько людей получили доступ впервые и сколько продлили. Только администратор.
import { accessMonthlyStats } from "@/entities/access/server";
import { withUser } from "@/shared/api/route-helpers";

export async function GET() {
  return withUser((user) => accessMonthlyStats(user.id));
}
