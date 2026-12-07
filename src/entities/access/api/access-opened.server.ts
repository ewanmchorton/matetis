// Сообщение человеку, когда администратор впервые открыл ему доступ.
// Вход через Telegram – пишет бот. Вход по почте – письмо. Продление уже идущего доступа молчит.
import { and, eq, gt, lte } from "drizzle-orm";

import { isTelegramContact } from "@/shared/auth/contact";
import { appPath } from "@/shared/config/app-path";
import { routes } from "@/shared/config/routes";

import { APP_NAME } from "@/shared/config/brand";
import { accessPeriod, db, user } from "@/shared/db";
import { personByContact } from "@/shared/db/person-by-contact";
import { sendEmail } from "@/shared/email/send-email";
import { sendTelegramMessage } from "@/shared/telegram/bot-api";

/** Ссылка на программу на этом сайте. */
export function programLink() {
  const origin = (process.env.BETTER_AUTH_URL ?? "http://localhost:4317").replace(/\/$/, "");
  return new URL(appPath(routes.program), origin).href;
}

/** Текст сообщения: и для бота, и для письма. */
export function accessOpenedText() {
  return `Доступ к программе ${APP_NAME} открыт. Открыть программу: ${programLink()}`;
}

async function registeredPerson(contact: string) {
  const columns = { email: user.email, telegramId: user.telegramId };
  const [row] = await db.select(columns).from(user).where(personByContact(contact)).limit(1);
  return row ?? null;
}

/** Сообщить человеку, что доступ открыт. Ошибка отправки не отменяет само открытие. */
export async function notifyAccessOpened(contact: string) {
  try {
    const person = await registeredPerson(contact);
    if (!person) return;
    const text = accessOpenedText();
    const chatId = person.telegramId ? Number(person.telegramId) : NaN;
    if (Number.isInteger(chatId)) {
      await sendTelegramMessage(chatId, text);
      return;
    }
    if (person.email) {
      await sendEmail({ to: person.email, subject: `Доступ к программе ${APP_NAME} открыт`, text });
    }
  } catch (error) {
    console.error("Сообщение об открытом доступе не отправлено", error);
  }
}

/** Обрабатываем только наступившие и действующие периоды, по одному под блокировкой. */
export async function sendScheduledOpenings(now = new Date()) {
  // Отложенный доступ начинается в полночь по Минску. Даже при перезапуске
  // сервера сегодняшние сообщения ждут ещё три часа.
  const latestOpening = new Date(now.getTime() - 3 * 60 * 60_000);
  const due = and(lte(accessPeriod.notifyAfter, now), lte(accessPeriod.startsAt, latestOpening), gt(accessPeriod.endsAt, now));
  for (;;) {
    const found = await db.transaction(async (tx) => {
      const [period] = await tx.select({ id: accessPeriod.id, contact: accessPeriod.contact })
        .from(accessPeriod).where(due).orderBy(accessPeriod.notifyAfter).limit(1).for("update", { skipLocked: true });
      if (!period) return false;
      const text = "Доступ в приложение открыт";
      let delivered = false;
      try {
        if (isTelegramContact(period.contact)) {
          const [person] = await tx.select({ telegramId: user.telegramId }).from(user)
            .where(personByContact(period.contact)).limit(1);
          if (person?.telegramId) {
            await sendTelegramMessage(Number(person.telegramId), text, { silent: true });
            delivered = true;
          }
        } else {
          await sendEmail({ to: period.contact, subject: text, text: text + "\n" + programLink() });
          delivered = true;
        }
      } catch {
        console.error("Не удалось отправить уведомление об открытии доступа", period.id);
      }
      await tx.update(accessPeriod).set({
        notifyAfter: delivered ? null : new Date(now.getTime() + 10 * 60_000),
      }).where(eq(accessPeriod.id, period.id));
      return true;
    });
    if (!found) break;
  }
}
