// Навигатор дня: GET – послание и задание на сегодня, POST – «Прочитано».
import { currentElementPictures } from "@/entities/element/server";
import { getMyNavigator, markNavigatorRead } from "@/entities/program/server";
import { readJsonObject, withPaidUser } from "@/shared/api/route-helpers";

export async function GET() {
  return withPaidUser(async (user) => {
    const now = new Date();
    const [navigator, pictures] = await Promise.all([getMyNavigator(user.id, now), currentElementPictures(now)]);
    if (!navigator) return null;
    return { ...navigator, imageSrc: pictures.practice[0]?.url ?? pictures.main?.url ?? null };
  });
}

export async function POST(request: Request) {
  const { messageId, cycleDay } = await readJsonObject(request);
  return withPaidUser((user) => markNavigatorRead(user.id, new Date(),
    messageId === undefined && cycleDay === undefined ? undefined : { messageId, cycleDay },
  ));
}
