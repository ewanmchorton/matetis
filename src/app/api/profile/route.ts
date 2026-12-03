// Данные экрана «Профиль»: имя, почта или ник в Telegram, тип, дата рождения, спутник, настройки, друзья и входящие запросы.
import { withPaidUser } from "@/shared/api/route-helpers";
import { getMyProfile } from "@/views/profile/server";

export function GET() {
  return withPaidUser(getMyProfile);
}
