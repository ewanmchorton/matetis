// Ник из входа через Telegram попадает в контакты сам. Только серверный код.
// Если админ уже записал другой ник, его не затираем.
import { eq } from "drizzle-orm";

import { normalizeTelegramUsername } from "@/shared/auth/contact";
import { db, personReach } from "@/shared/db";

/** Записать ник для связи, если в контактах его ещё нет. */
export async function rememberTelegramReach(contact: string | null, username: string | null) {
  const nick = normalizeTelegramUsername(username);
  if (!contact || !nick) return;
  const [row] = await db
    .select({ telegram: personReach.telegramUsername })
    .from(personReach)
    .where(eq(personReach.contact, contact))
    .limit(1);
  if (row?.telegram) return;
  if (row) {
    await db.update(personReach).set({ telegramUsername: nick, updatedAt: new Date() }).where(eq(personReach.contact, contact));
    return;
  }
  await db.insert(personReach).values({ contact, telegramUsername: nick, phone: null, preferred: "telegram" });
}
