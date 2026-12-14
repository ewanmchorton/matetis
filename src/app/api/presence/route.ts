// Человек открыл приложение. Пока приходят такие сигналы, уведомления ему не отправляем.
import { rememberAppOpen } from "@/entities/person-settings/server";
import { withUser } from "@/shared/api/route-helpers";

export async function POST() {
  return withUser(async (user) => {
    await rememberAppOpen(user.id);
    return { ok: true, build: process.env.NEXT_PUBLIC_APP_BUILD };
  });
}
