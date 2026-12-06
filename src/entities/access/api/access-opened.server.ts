// Сообщение человеку, когда администратор впервые открыл ему доступ.
// Вход через Telegram – пишет бот. Вход по почте – письмо. Продление уже идущего доступа молчит.
import { appPath } from "@/shared/config/app-path";
import { routes } from "@/shared/config/routes";

import { APP_NAME } from "@/shared/config/brand";
import { db, user } from "@/shared/db";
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
