import { getMyAccess, hasAccess } from "@/entities/access/server";
import { offlineWeek, markNavigatorRead, setPracticeDone, todayFor } from "@/entities/program/api/my-program.server";
import { enterProgram } from "@/entities/program/api/program-visits.server";
import { offlinePermit, validPermit } from "@/entities/program/api/offline-permit.server";
import { afterPracticeMarked } from "@/entities/together/server";
import { readJsonObject, withUser } from "@/shared/api/route-helpers";
import { AppError } from "@/shared/lib/app-error";

export async function GET() {
  return withUser(async user => {
    const { status } = await getMyAccess(user);
    if (status.kind !== "active") throw new AppError("no_access", "Нужен доступ к программе");
    const pack = await offlineWeek(user.id, status.until);
    const permits = Object.fromEntries(pack.days.map(({ date }) =>
      [date, offlinePermit(user.id, date, pack.base.timeZone)]));
    return { ...pack, permits };
  });
}

export async function POST(request: Request) {
  return withUser(async user => {
    const { day, zone, signature, at, kind, id, done, cycleDay } = await readJsonObject(request);
    if (typeof day !== "string" || typeof zone !== "string" || typeof at !== "number" ||
        !Number.isSafeInteger(at) || at > Date.now() || !validPermit(user.id, day, zone, signature)) {
      throw new AppError("forbidden", "Не удалось подтвердить день программы");
    }
    const moment = new Date(at);
    if (!Number.isFinite(moment.getTime()) || await todayFor(user.id, moment) !== day || !(await hasAccess(user, moment))) {
      throw new AppError("forbidden", "В этот день программа была недоступна");
    }
    if (kind === "visit") {
      await enterProgram(user.id, day);
      return { ok: true };
    }
    if (kind === "read" && typeof id === "string" && typeof cycleDay === "number") {
      // Как и онлайн, отвечаем marked: false, если задание сменилось.
      // Повтор такого запроса никогда не поможет, а за ним в очереди могут быть практики.
      return markNavigatorRead(user.id, moment, { messageId: id, cycleDay });
    }
    if (kind !== "practice" || typeof id !== "string" || typeof done !== "boolean") {
      throw new AppError("invalid", "Неизвестная отметка");
    }
    const result = await setPracticeDone(user.id, id, done, moment);
    if (done) await afterPracticeMarked(user.id, moment);
    return result;
  });
}
