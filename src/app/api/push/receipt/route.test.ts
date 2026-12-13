import { eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";

import { db, pushAttempt } from "@/shared/db";
import { savePushSubscription, sendPushToUser } from "@/shared/push/subscriptions.server";
import { clearDatabase, createPerson } from "../../../../../tests/people";
import { POST } from "./route";

const send = vi.hoisted(() => vi.fn());
vi.mock("@/shared/push/send-push", () => ({ sendPush: send }));
vi.mock("@/shared/auth/session", () => ({ getCurrentUser: async () => ({ id: viewer }) }));

let viewer: string;
const message = { title: "МАТЭТИС", body: "Тест", url: "/program", topic: "morning" };
const keys = { p256dh: "key", auth: "auth" };

beforeEach(async () => {
  await clearDatabase();
  viewer = await createPerson("Анна");
  await savePushSubscription(viewer, { endpoint: "https://push.example/1", keys });
  send.mockReset().mockResolvedValue("sent");
});

function report(receiptId: string, stage: string, listed?: boolean) {
  return POST(new Request("https://example.test/api/push/receipt", {
    method: "POST",
    body: JSON.stringify({ receiptId, stage, listed }),
  }));
}

it.each(["morning", "evening", "phrase"])("записывает отправку и ответ браузера для %s", async (topic) => {
  expect(await sendPushToUser(viewer, { ...message, topic })).toBe(1);
  const { receiptId } = send.mock.calls[0][1];
  expect(receiptId).toBeTruthy();
  await report(receiptId, "display-accepted", false);
  await report(receiptId, "received");
  await report(receiptId, "display-failed");
  const [row] = await db.select().from(pushAttempt);
  expect(row).toMatchObject({
    id: receiptId, userId: viewer, topic, providerResult: "sent", receivedAt: expect.any(Date),
    displayAt: expect.any(Date), displayAccepted: true, listed: false,
  });
});

it("различает подписки и сохраняет сбой, даже когда другая отправка успешна", async () => {
  await savePushSubscription(viewer, { endpoint: "https://push.example/2", keys });
  send.mockRejectedValueOnce(new Error("network"));
  expect(await sendPushToUser(viewer, message)).toBe(1);
  const rows = await db.select().from(pushAttempt);
  expect(new Set(rows.map(row => row.subscriptionId)).size).toBe(2);
  expect(rows.map(row => row.providerResult).sort()).toEqual(["failed", "sent"]);
});

it("игнорирует чужую квитанцию и принимает старый формат без проверки списка", async () => {
  await sendPushToUser(viewer, message);
  const { receiptId } = send.mock.calls[0][1];
  const owner = viewer;
  viewer = await createPerson("Другой");
  await report(receiptId, "display-accepted", true);
  viewer = owner;
  await report(receiptId, "display-failed");
  const [row] = await db.select().from(pushAttempt).where(eq(pushAttempt.id, receiptId));
  expect(row).toMatchObject({ displayAccepted: false, listed: null });
});

it("удаляет только попытки старше семи суток", async () => {
  const { prunePushAttempts } = await import("@/shared/push/attempts.server");
  await sendPushToUser(viewer, message);
  await db.update(pushAttempt).set({ createdAt: new Date(Date.now() - 8 * 86400000) });
  await sendPushToUser(viewer, { ...message, topic: "evening" });
  await prunePushAttempts();
  expect((await db.select().from(pushAttempt)).map(row => row.topic)).toEqual(["evening"]);
});
