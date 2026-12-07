import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearDatabase, createPerson, createTelegramPerson } from "../../../../tests/people";

import { sendScheduledOpenings } from "./access-opened.server";
import { closeAccess, extendAccess } from "./access.server";

const sent = vi.hoisted(() => ({
  email: [] as { to: string; subject: string; text: string }[],
  telegram: [] as { chatId: number; text: string; silent?: boolean }[],
}));

vi.mock("@/shared/email/send-email", () => ({
  sendEmail: async (message: { to: string; subject: string; text: string }) => {
    sent.email.push(message);
  },
}));

vi.mock("@/shared/telegram/bot-api", () => ({
  sendTelegramMessage: async (chatId: number, text: string, options?: { silent: boolean }) => {
    sent.telegram.push({ chatId, text, ...options });
  },
}));

let admin: string;
const savedUrl = process.env.BETTER_AUTH_URL;
const savedBase = process.env.NEXT_PUBLIC_BASE_PATH;

beforeEach(async () => {
  await clearDatabase();
  sent.email = [];
  sent.telegram = [];
  process.env.BETTER_AUTH_URL = "https://matetis.ru";
  process.env.NEXT_PUBLIC_BASE_PATH = "/app";
  admin = await createPerson("Татьяна Валерьевна", "admin");
});

afterEach(() => {
  process.env.BETTER_AUTH_URL = savedUrl;
  process.env.NEXT_PUBLIC_BASE_PATH = savedBase;
});

const link = "https://matetis.ru/app/program";

describe("Сообщение об открытом доступе", () => {
  it("вошедшему по почте приходит письмо со ссылкой на программу", async () => {
    await createPerson("Ольга", "user", "olga@example.ru");
    await extendAccess(admin, "olga@example.ru", { months: 1 });
    expect(sent.telegram).toEqual([]);
    expect(sent.email).toEqual([
      {
        to: "olga@example.ru",
        subject: "Доступ к программе МАТЭТИС открыт",
        text: `Доступ к программе МАТЭТИС открыт. Открыть программу: ${link}`,
      },
    ]);
  });

  it("вошедшему через Telegram пишет бот, в тот же чат", async () => {
    await createTelegramPerson("Олег", "555", "oleg_tg");
    await extendAccess(admin, "@oleg_tg", { months: 1 });
    expect(sent.email).toEqual([]);
    expect(sent.telegram).toEqual([
      { chatId: 555, text: `Доступ к программе МАТЭТИС открыт. Открыть программу: ${link}` },
    ]);
  });

  it("продление уже открытого доступа молчит, повторное открытие после окончания пишет снова", async () => {
    await createPerson("Ольга", "user", "olga@example.ru");
    const start = new Date("2026-01-10T10:00:00Z");
    await extendAccess(admin, "olga@example.ru", { months: 1 }, start);
    await extendAccess(admin, "olga@example.ru", { months: 1 }, start);
    expect(sent.email).toHaveLength(1);
    await closeAccess(admin, "olga@example.ru", new Date("2026-03-01T10:00:00Z"));
    await extendAccess(admin, "olga@example.ru", { months: 1 }, new Date("2026-03-01T10:00:00Z"));
    expect(sent.email).toHaveLength(2);
  });

  it("человека ещё нет в приложении – писать некому", async () => {
    await extendAccess(admin, "nobody@example.ru", { months: 1 });
    expect(sent.email).toEqual([]);
    expect(sent.telegram).toEqual([]);
  });
});

it("пишет без звука с 03:00 по Минску, пропускает отменённый период и повторную проверку", async () => {
  const before = new Date("2026-12-07T20:59:59Z");
  const sendAt = new Date("2026-12-08T00:00:00Z");
  await createTelegramPerson("Олег", "555", "oleg_tg");
  for (const contact of ["@oleg_tg", "olga@example.ru", "cancel@example.ru"]) {
    await extendAccess(admin, contact, { months: 1, startsOn: "2026-12-08" }, before);
  }
  await closeAccess(admin, "cancel@example.ru", before);
  await sendScheduledOpenings(new Date(sendAt.getTime() - 1));
  expect(sent.telegram).toEqual([]);
  expect(sent.email).toEqual([]);
  await Promise.all([sendScheduledOpenings(sendAt), sendScheduledOpenings(sendAt)]);
  await sendScheduledOpenings(sendAt);
  expect(sent.telegram).toEqual([{ chatId: 555, text: "Доступ в приложение открыт", silent: true }]);
  expect(sent.email.map(({ to }) => to)).toEqual(["olga@example.ru"]);
});
