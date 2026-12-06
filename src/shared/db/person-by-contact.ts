import { eq, sql, type SQL } from "drizzle-orm";

import { user } from "./schema/auth";

/** Контакт нормализован. Ник Telegram относится только к аккаунту с Telegram ID. */
export function personByContact(contact: string): SQL {
  if (contact.startsWith("tg:")) return eq(user.telegramId, contact.slice(3));
  if (contact.startsWith("@")) {
    return sql`${user.telegramId} is not null and ${user.telegramUsername} = ${contact.slice(1)}`;
  }
  return sql`lower(${user.email}) = ${contact}`;
}
