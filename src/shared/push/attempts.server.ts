import { and, eq, isNull, lt, sql } from "drizzle-orm";

import { db, pushAttempt } from "@/shared/db";

// Создаём запись до отправки, потому что телефон может ответить быстрее службы доставки.
export async function beginPushAttempt(userId: string, subscriptionId: string, topic: string) {
  try {
    const [row] = await db.insert(pushAttempt)
      .values({ userId, subscriptionId, topic })
      .returning({ id: pushAttempt.id });
    return row.id;
  } catch {
    console.error("Не удалось записать начало отправки уведомления");
    return undefined;
  }
}

export async function finishPushAttempt(id: string, result: "sent" | "gone" | "skipped" | "failed") {
  try {
    await db.update(pushAttempt)
      .set({ providerResult: result, providerAt: sql`now()` })
      .where(eq(pushAttempt.id, id));
  } catch {
    console.error("Не удалось записать ответ службы уведомлений", id);
  }
}

// Два запроса могут прийти в любом порядке. Сохраняем первый ответ каждого вида.
export async function recordPushReceipt(
  userId: string,
  id: string,
  stage: "received" | "display-accepted" | "display-failed",
  listed?: boolean,
) {
  const match = and(eq(pushAttempt.id, id), eq(pushAttempt.userId, userId));
  if (stage === "received") {
    await db.update(pushAttempt).set({ receivedAt: sql`now()` })
      .where(and(match, isNull(pushAttempt.receivedAt)));
    return;
  }
  const accepted = stage === "display-accepted";
  await db.update(pushAttempt)
    .set({ displayAt: sql`now()`, displayAccepted: accepted, listed: accepted ? listed : null })
    .where(and(match, isNull(pushAttempt.displayAt)));
}

export async function prunePushAttempts() {
  await db.delete(pushAttempt).where(lt(pushAttempt.createdAt, sql`now() - interval '168 hours'`));
}
