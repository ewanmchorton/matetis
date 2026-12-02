// Личная ссылка-приглашение: код (GET) и вход по чужому коду (POST { code }).
// Принять можно и без доступа: дружба запишется и будет видна, когда доступ откроют.
import { acceptInvite, getMyInviteCode } from "@/entities/friendship/server";
import { readJsonObject, withUser } from "@/shared/api/route-helpers";

export function GET() {
  return withUser(async (user) => ({ code: await getMyInviteCode(user.id) }));
}

export async function POST(request: Request) {
  const { code } = await readJsonObject(request);
  return withUser(async (user) => {
    const { friend } = await acceptInvite(user.id, code);
    return { friend: friend && { id: friend.id, name: friend.name } };
  });
}
