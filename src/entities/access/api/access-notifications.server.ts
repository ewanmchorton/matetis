// Уведомления администратору о доступах. Только серверный код.
// Заявка – сразу, на каждую. Доступ скоро закончится – одна сводка в день в 10:00 по Минску,
// если есть кого упомянуть; каждый человек попадает в сводку один раз за срок доступа.
import { and, eq, gte, inArray } from "drizzle-orm";

import { assertAdmin } from "@/shared/auth/assert-admin";
import { contactOf, type ContactPerson } from "@/shared/auth/contact";
import { APP_NAME } from "@/shared/config/brand";
import { routes } from "@/shared/config/routes";
import { accessExpiryReminder, db, pushSubscription, user } from "@/shared/db";
import { sendPush, type PushMessage } from "@/shared/push/send-push";
import { removePushSubscription, savePushSubscription, type SubscriptionInput } from "@/shared/push/subscriptions.server";

import { accessStatusOf, EXPIRING_DAYS, listAccessItems } from "./access.server";

/** Час сводки по Минску. */
export const DIGEST_HOUR = 10;
/** В Беларуси нет перехода на летнее время: всегда UTC+3. */
const MINSK_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Сохранить устройство, на которое администратор разрешил уведомления. */
export async function saveMyPushSubscription(adminId: string, input: SubscriptionInput) {
  await assertAdmin(adminId);
  return savePushSubscription(adminId, input, "admin");
}

/** Выключить уведомления на этом устройстве. */
export async function removeMyPushSubscription(adminId: string, endpoint: unknown) {
  return removePushSubscription(adminId, endpoint);
}

/** Отправить всем устройствам администраторов. Ошибка одного устройства не мешает остальным. */
async function notifyAdmins(message: PushMessage) {
  const targets = await db
    .select({ endpoint: pushSubscription.endpoint, p256dh: pushSubscription.p256dh, auth: pushSubscription.auth })
    .from(pushSubscription)
    .innerJoin(user, eq(user.id, pushSubscription.userId))
    .where(and(eq(user.role, "admin"), eq(pushSubscription.audience, "admin")));
  const gone: string[] = [];
  await Promise.all(
    targets.map(async (target) => {
      try {
        if ((await sendPush(target, { ...message, icon: "admin-icon-192.png" })) === "gone") gone.push(target.endpoint);
      } catch (error) {
        console.error("Уведомление не отправлено", error);
      }
    }),
  );
  if (gone.length) await db.delete(pushSubscription).where(inArray(pushSubscription.endpoint, gone));
}

/** Человек прошёл тест: если доступа нет – это заявка, сразу сообщаем администратору. */
export async function notifyNewRequest(person: ContactPerson & { id: string; name: string; role?: string | null }) {
  const { kind } = await accessStatusOf(person, new Date());
  if (kind === "active" || kind === "staff" || kind === "scheduled") return;
  await notifyAdmins({
    title: APP_NAME,
    body: `Новая заявка: ${person.name || contactOf(person)}`,
    url: `${routes.adminMatetis}?filter=request`,
  });
}

/** «У 1 человека», «у 3 человек», «у 21 человека». */
export function peopleCount(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  const word = last === 1 && lastTwo !== 11 ? "человека" : "человек";
  return `${count} ${word}`;
}

/** Начало сегодняшних суток по Минску и текущий час там. */
function minskClock(now: Date) {
  const minsk = new Date(now.getTime() + MINSK_OFFSET_MS);
  const dayStart = new Date(Date.UTC(minsk.getUTCFullYear(), minsk.getUTCMonth(), minsk.getUTCDate()) - MINSK_OFFSET_MS);
  return { hour: minsk.getUTCHours(), dayStart };
}

/**
 * Ежедневная сводка «доступ скоро закончится». Вызывается по таймеру несколько раз в час:
 * отправляет не раньше DIGEST_HOUR и не больше одного раза в сутки. Возвращает, сколько людей в сводке.
 */
export async function sendExpiringDigest(now = new Date()): Promise<number> {
  const { hour, dayStart } = minskClock(now);
  if (hour < DIGEST_HOUR) return 0;
  const [sentToday] = await db
    .select({ contact: accessExpiryReminder.contact })
    .from(accessExpiryReminder)
    .where(gte(accessExpiryReminder.sentAt, dayStart))
    .limit(1);
  if (sentToday) return 0;

  const [items, reminded] = await Promise.all([
    listAccessItems("", now),
    db.select({ contact: accessExpiryReminder.contact, accessUntil: accessExpiryReminder.accessUntil }).from(accessExpiryReminder),
  ]);
  const alreadyReminded = new Set(reminded.map((row) => `${row.contact}|${row.accessUntil.getTime()}`));
  const expiring = items.flatMap((item) =>
    item.status.kind === "active" &&
    item.status.expiring &&
    !alreadyReminded.has(`${item.contact}|${item.status.until.getTime()}`)
      ? [{ contact: item.contact, accessUntil: item.status.until }]
      : [],
  );
  if (expiring.length === 0) return 0;

  await db
    .insert(accessExpiryReminder)
    .values(expiring.map((row) => ({ ...row, sentAt: now })))
    .onConflictDoNothing();
  await notifyAdmins({
    title: APP_NAME,
    body: `У ${peopleCount(expiring.length)} доступ закончится в ближайшие ${EXPIRING_DAYS} дня`,
    url: `${routes.adminMatetis}?filter=expiring`,
  });
  return expiring.length;
}
