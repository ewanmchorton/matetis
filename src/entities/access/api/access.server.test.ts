import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getMyProgram } from "@/entities/program/server";
import { getStudentForAdmin } from "@/entities/student/server";
import { getTypeTestHistoryForAdmin, saveMyTypeTest } from "@/entities/type-test-attempt/server";
import { accessPeriod, accessSettings, db, user } from "@/shared/db";

import { clearDatabase, createPerson, createTelegramPerson } from "../../../../tests/people";
import {
  addMonths,
  accessMonthlyStats,
  closeAccess,
  deleteMatetisProfile,
  extendAccess,
  savePersonReach,
  getAccessCardForAdmin,
  getAccessSettingsForAdmin,
  getMyAccess,
  hasAccess,
  listAccessForAdmin,
  statusFromPeriods,
  updateAccessSettings,
} from "./access.server";

vi.mock("./access-opened.server", () => ({ notifyAccessOpened: vi.fn() }));

const DAY = 24 * 60 * 60 * 1000;
const jan10 = new Date("2026-01-10T12:00:00Z");
const later = (from: Date, days: number) => new Date(from.getTime() + days * DAY);

let admin: string;
let manager: string;

beforeEach(async () => {
  await clearDatabase();
  await db
    .update(accessSettings)
    .set({ adminPhone: "+375293344101", adminTelegram: "vernojit", firstMonthCents: 2000, monthCents: 500, threeMonthsCents: 1000 });
  admin = await createPerson("Татьяна Валерьевна", "admin");
  manager = await createPerson("Контент", "content_manager");
});

const anna = { email: "anna@example.ru" };

async function registerAnna() {
  const id = await createPerson("Анна", "user", anna.email);
  return { id, email: anna.email, role: "user" };
}

describe("Доступ по почте", () => {
  it("почта, добавленная заранее, после регистрации даёт доступ", async () => {
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    const person = await registerAnna();
    expect(await hasAccess(person, later(jan10, 1))).toBe(true);
  });

  it("прошёл тест без записей о доступе – статус «заявка», доступа нет", async () => {
    const person = await registerAnna();
    await saveMyTypeTest(person.id, { group1: "А", group2: "2" });
    expect((await getMyAccess(person)).status.kind).toBe("request");
    expect(await hasAccess(person)).toBe(false);
  });

  it("почта с заглавными буквами и пробелами находит ту же запись", async () => {
    await extendAccess(admin, "  Anna@Example.RU ", { months: 1 }, jan10);
    const card = await getAccessCardForAdmin(admin, "anna@example.ru", jan10);
    expect(card.periods).toHaveLength(1);
    expect(card.contact).toBe("anna@example.ru");
  });

  it("неверная почта не сохраняется", async () => {
    await expect(extendAccess(admin, "anna@", { months: 1 })).rejects.toThrow("Введите почту или ник в Telegram");
  });

  it("администратор и контент-менеджер пользуются приложением без подписки", async () => {
    expect(await hasAccess({ id: admin, email: "a@test.local", role: "admin" })).toBe(true);
    expect(await hasAccess({ id: manager, email: "m@test.local", role: "content_manager" })).toBe(true);
  });

  it("свой статус приходит вместе с почтой и контактом администратора", async () => {
    const person = await registerAnna();
    expect(await getMyAccess(person)).toMatchObject({
      contact: "anna@example.ru",
      adminPhone: "+375293344101",
      adminTelegram: "vernojit",
    });
  });
});

describe("Доступ по нику в Telegram", () => {
  async function registerByTelegram(telegramId: string, telegramUsername: string | null) {
    const id = await createTelegramPerson("Олег", telegramId, telegramUsername);
    return { id, telegramId, telegramUsername, role: "user" };
  }

  it("ник, добавленный заранее с @ и заглавными буквами, после входа через Telegram даёт доступ", async () => {
    const card = await extendAccess(admin, " @Oleg_Tg ", { months: 1 }, jan10);
    expect(card.contact).toBe("@oleg_tg");
    expect(card.name).toBeNull();
    const oleg = await registerByTelegram("111", "oleg_tg");
    expect(await hasAccess(oleg, later(jan10, 1))).toBe(true);
    expect((await getAccessCardForAdmin(admin, "oleg_tg", jan10)).name).toBe("Олег");
  });

  it("карточка по нику показывает матэтиса и его тест, если тот же ник записан у сотрудника", async () => {
    await db.update(user).set({ email: "editor@example.ru", telegramUsername: "oleg_tg" }).where(eq(user.id, manager));
    expect((await getAccessCardForAdmin(admin, "@oleg_tg")).userId).toBeNull();

    const oleg = await registerByTelegram("111", "oleg_tg");
    await saveMyTypeTest(oleg.id, { group1: "С", group2: "2" });

    const card = await getAccessCardForAdmin(admin, "@oleg_tg");
    expect(card).toMatchObject({ userId: oleg.id, name: "Олег", role: "user", loginEmail: null });
    expect((await getTypeTestHistoryForAdmin(admin, oleg.id))[0]?.type.name).toBe("Перфекционист");
    expect(await getAccessCardForAdmin(admin, "editor@example.ru")).toMatchObject({
      userId: manager,
      role: "content_manager",
    });
  });

  it("свой контакт у вошедшего через Telegram – ник с @", async () => {
    const oleg = await registerByTelegram("111", "oleg_tg");
    expect((await getMyAccess(oleg)).contact).toBe("@oleg_tg");
  });

  it("человек без ника виден в списке по номеру, доступ открывается по нему", async () => {
    const noNick = await registerByTelegram("222", null);
    const [item] = await listAccessForAdmin(admin);
    expect(item.contact).toBe("tg:222");
    await extendAccess(admin, item.contact, { months: 1 }, jan10);
    expect(await hasAccess(noNick, later(jan10, 1))).toBe(true);
  });

  it("не почта и не ник не принимается", async () => {
    for (const wrong of ["", "@abc", "oleg tg", "олег", "@oleg@mail.ru"]) {
      await expect(extendAccess(admin, wrong, { months: 1 })).rejects.toThrow("Введите почту или ник в Telegram");
    }
  });
});

describe("Продление", () => {
  it("идущий доступ продлевается с даты окончания", async () => {
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    const card = await extendAccess(admin, anna.email, { months: 1 }, later(jan10, 20));
    expect(card.status).toMatchObject({ kind: "active", until: new Date("2026-03-10T12:00:00Z") });
  });

  it("закончившийся доступ продлевается с текущего момента", async () => {
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    const now = new Date("2026-03-01T09:00:00Z");
    const card = await extendAccess(admin, anna.email, { months: 1 }, now);
    expect(card.periods[0]).toMatchObject({ startsAt: now, endsAt: new Date("2026-04-01T09:00:00Z") });
  });

  it("«до даты» заканчивается в указанный день и не раньше текущего окончания", async () => {
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    await expect(
      extendAccess(admin, anna.email, { until: "2026-02-01T00:00:00Z", amountCents: 0 }, jan10),
    ).rejects.toThrow("Дата окончания должна быть позже");
    const card = await extendAccess(admin, anna.email, { until: "2026-06-01T00:00:00Z", amountCents: 2500 }, jan10);
    expect(card.status).toMatchObject({ kind: "active", until: new Date("2026-06-01T00:00:00Z") });
  });

  it("31 января + 1 месяц – последний день февраля", () => {
    expect(addMonths(new Date("2026-01-31T10:00:00Z"), 1)).toEqual(new Date("2026-02-28T10:00:00Z"));
  });

  it("неизвестный срок не принимается", async () => {
    await expect(extendAccess(admin, anna.email, { months: 2 })).rejects.toThrow("Выберите срок");
  });
});

describe("Суммы", () => {
  it("первый месяц – 20 €, дальше месяц – 5 €, три месяца – 10 €", async () => {
    let card = await getAccessCardForAdmin(admin, anna.email, jan10);
    expect(card.suggestedAmounts).toEqual({ 1: 2000, 3: null, 12: null });
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    card = await getAccessCardForAdmin(admin, anna.email, jan10);
    expect(card.suggestedAmounts).toEqual({ 1: 500, 3: 1000, 12: null });
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    card = await extendAccess(admin, anna.email, { months: 3 }, jan10);
    expect(card.periods.map((period) => period.amountCents)).toEqual([1000, 500, 2000]);
  });

  it("поправленная сумма сохраняется", async () => {
    const card = await extendAccess(admin, anna.email, { months: 1, amountCents: 1500 }, jan10);
    expect(card.periods[0].amountCents).toBe(1500);
  });

  it("без цены (12 месяцев и до даты) доступ открывается, сумма не записывается", async () => {
    const year = await extendAccess(admin, anna.email, { months: 12 }, jan10);
    expect(year.periods[0].amountCents).toBeNull();
    const until = await extendAccess(admin, "boris@example.ru", { until: "2026-06-01T00:00:00Z" }, jan10);
    expect(until.periods[0].amountCents).toBeNull();
    expect(until.status.kind).toBe("active");
  });

  it("цены из настроек меняет администратор, новые суммы подставляются сразу", async () => {
    await updateAccessSettings(admin, { firstMonthCents: 3000 });
    expect((await getAccessCardForAdmin(admin, anna.email)).suggestedAmounts[1]).toBe(3000);
    expect((await getAccessSettingsForAdmin(admin)).monthCents).toBe(500);
  });

  it("телефон в настройках сохраняется без пробелов и дефисов", async () => {
    const settings = await updateAccessSettings(admin, { adminPhone: "+375 29 111-22-33" });
    expect(settings.adminPhone).toBe("+375291112233");
    await expect(updateAccessSettings(admin, { adminPhone: "позвонить" })).rejects.toThrow("Телефон");
  });

  it("ник в Telegram сохраняется без @", async () => {
    expect((await updateAccessSettings(admin, { adminTelegram: "@vernojit" })).adminTelegram).toBe("vernojit");
    await expect(updateAccessSettings(admin, { adminTelegram: "Татьяна" })).rejects.toThrow("Ник в Telegram");
  });
});

describe("Статусы на границах", () => {
  const until = new Date("2026-02-10T12:00:00Z");
  const periods = [{ startsAt: jan10, endsAt: until }];

  it("ровно за 3 дня – «закончится через 3 дня»", () => {
    expect(statusFromPeriods(periods, later(until, -3))).toMatchObject({ kind: "active", daysLeft: 3, expiring: true });
  });

  it("за 3 дня и минуту – ещё обычный доступ", () => {
    const now = new Date(until.getTime() - 3 * DAY - 60_000);
    expect(statusFromPeriods(periods, now)).toMatchObject({ kind: "active", expiring: false });
  });

  it("в день окончания до нужного часа доступ ещё есть", () => {
    expect(statusFromPeriods(periods, new Date(until.getTime() - 60_000))).toMatchObject({ kind: "active", daysLeft: 1 });
  });

  it("в момент окончания и на следующий день – «закончился»", () => {
    expect(statusFromPeriods(periods, until)).toEqual({ kind: "expired", endedAt: until });
    expect(statusFromPeriods(periods, later(until, 1))).toEqual({ kind: "expired", endedAt: until });
  });
});

describe("Закрытие доступа", () => {
  it("доступ прекращается сразу, история остаётся", async () => {
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    await extendAccess(admin, anna.email, { months: 1 }, jan10);
    const now = later(jan10, 5);
    const card = await closeAccess(admin, anna.email, now);
    expect(card.status.kind).toBe("expired");
    expect(card.periods).toHaveLength(2);
    expect(await hasAccess({ ...(await registerAnna()) }, now)).toBe(false);
  });
});

describe("Список «Доступы»", () => {
  it("показывает зарегистрированных и добавленных заранее, заявки сверху; сотрудников нет", async () => {
    const person = await registerAnna();
    await saveMyTypeTest(person.id, { group1: "А", group2: "2" });
    await extendAccess(admin, "boris@example.ru", { months: 1 });
    const list = await listAccessForAdmin(admin);
    expect(list.map((item) => [item.contact, item.name, item.status.kind])).toEqual([
      ["anna@example.ru", "Анна", "request"],
      ["boris@example.ru", null, "active"],
    ]);
  });

  it("поиск по части почты или имени", async () => {
    await registerAnna();
    await extendAccess(admin, "boris@example.ru", { months: 1 });
    expect((await listAccessForAdmin(admin, "анн")).map((item) => item.contact)).toEqual(["anna@example.ru"]);
    expect((await listAccessForAdmin(admin, "BORIS")).map((item) => item.contact)).toEqual(["boris@example.ru"]);
  });
});

describe("Как писать человеку", () => {
  it("админ записывает ник, телефон и Viber, карточка их возвращает", async () => {
    await registerAnna();
    const card = await savePersonReach(admin, " Anna@Example.RU ", {
      telegram: "@Anna_K",
      phone: "+375 29 111-22-33",
      preferred: "viber",
    });
    expect(card.contact).toBe("anna@example.ru");
    expect(card.reach).toEqual({ telegram: "anna_k", phone: "+375291112233", preferred: "viber" });
    expect((await getAccessCardForAdmin(admin, anna.email)).reach.preferred).toBe("viber");
  });

  it("ник из входа через Telegram сам появляется в контактах", async () => {
    await createTelegramPerson("Олег", "111", "oleg_tg");
    expect((await getAccessCardForAdmin(admin, "@oleg_tg")).reach).toEqual({
      telegram: "oleg_tg",
      phone: null,
      preferred: "telegram",
    });
  });

  it("записанный админом ник вход через Telegram не затирает", async () => {
    await createTelegramPerson("Олег", "111", "oleg_tg");
    await savePersonReach(admin, "@oleg_tg", { telegram: "other_nick", phone: "", preferred: "viber" });
    expect((await getAccessCardForAdmin(admin, "@oleg_tg")).reach).toEqual({
      telegram: "other_nick",
      phone: null,
      preferred: "viber",
    });
  });

  it("пустые поля стирают записанное", async () => {
    await savePersonReach(admin, anna.email, { telegram: "anna_k", phone: "+375291112233", preferred: "telegram" });
    const card = await savePersonReach(admin, anna.email, { telegram: "", phone: "", preferred: "telegram" });
    expect(card.reach).toEqual({ telegram: null, phone: null, preferred: "telegram" });
  });

  it("неверный телефон не сохраняется", async () => {
    await expect(savePersonReach(admin, anna.email, { phone: "291112233", preferred: "viber" })).rejects.toThrow(
      "Телефон – в формате +375291234567",
    );
  });
});

describe("Отложенный доступ", () => {
  it("доступ открывается по Минску, программа начинается при первом открытии позже", async () => {
    const now = new Date("2026-12-10T12:00:00+03:00");
    const start = new Date("2026-12-25T00:00:00+03:00");
    const card = await extendAccess(admin, anna.email, { months: 1, startsOn: "2026-12-25" }, now);
    expect(card.status).toEqual({ kind: "scheduled", startsAt: start });
    expect(card.periods[0].endsAt).toEqual(new Date("2027-01-25T00:00:00+03:00"));
    const person = await registerAnna();
    await saveMyTypeTest(person.id, { group1: "А", group2: "2" });

    expect((await getMyAccess(person, now)).status).toEqual({ kind: "scheduled", startsAt: start });
    expect(await hasAccess(person, new Date(start.getTime() - 1))).toBe(false);
    expect(await hasAccess(person, start)).toBe(true);
    expect((await getMyProgram(person.id, new Date("2026-12-27T12:00:00+03:00"))).programDay).toBe(1);
    expect((await getMyProgram(person.id, new Date("2026-12-28T12:00:00+03:00"))).programDay).toBe(2);
  });

  it("матэтису с активным доступом можно запланировать следующий период после окончания текущего", async () => {
    const now = new Date("2026-12-10T12:00:00+03:00");
    const expiry = new Date("2026-12-24T00:00:00+03:00");
    const person = await registerAnna();
    await extendAccess(admin, anna.email, { until: expiry }, now);
    await expect(extendAccess(admin, anna.email, { months: 1, startsOn: "2026-12-23" }, now)).rejects.toThrow("после окончания");
    const card = await extendAccess(admin, anna.email, { months: 1, startsOn: "2026-12-25" }, now);
    expect(card.status).toMatchObject({ kind: "active", until: expiry });
    expect((await getMyAccess(person, expiry)).status).toMatchObject({ kind: "scheduled" });
    expect(await hasAccess(person, new Date("2026-12-25T00:00:00+03:00"))).toBe(true);
  });

  it("сотруднику нельзя запланировать доступ по дате", async () => {
    await db.update(user).set({ email: "editor@example.ru" }).where(eq(user.id, manager));
    await expect(extendAccess(admin, "editor@example.ru", { months: 1, startsOn: "2026-12-25" }, jan10))
      .rejects.toThrow("только для матэтисов");
  });

  it("отмена запланированного доступа возвращает заявку и сохраняет историю", async () => {
    const now = new Date("2026-12-10T12:00:00+03:00");
    const person = await registerAnna();
    await saveMyTypeTest(person.id, { group1: "А", group2: "2" });
    await expect(extendAccess(admin, anna.email, { months: 1, startsOn: "2026-02-30" }, now)).rejects.toThrow("дату");
    await extendAccess(admin, anna.email, { months: 1, startsOn: "2026-12-25" }, now);
    await expect(extendAccess(admin, anna.email, { months: 1 }, now)).rejects.toThrow("уже запланирован");
    expect((await closeAccess(admin, anna.email, now)).periods).toHaveLength(1);
    expect((await getMyAccess(person, now)).status).toEqual({ kind: "request" });
    expect(await hasAccess(person, new Date("2026-12-25T12:00:00+03:00"))).toBe(false);
  });
});

describe("Статистика", () => {
  it("декабрь 2026 – ноябрь 2027 по Минску, без доступов администраторов", async () => {
    await extendAccess(admin, anna.email, { months: 1 }, new Date("2026-11-30T22:00:00Z"));
    await extendAccess(admin, anna.email, { months: 1 }, new Date("2026-12-15T10:00:00Z"));
    await extendAccess(admin, "boris@example.ru", { months: 1 }, new Date("2026-11-30T20:00:00Z"));
    await extendAccess(admin, "boris@example.ru", { months: 1 }, new Date("2026-12-02T10:00:00Z"));
    await extendAccess(admin, "clara@example.ru", { months: 1 }, new Date("2027-11-30T22:00:00Z"));

    const legacyStaff = await createPerson("Старая карточка", "admin");
    await db.update(user).set({ email: "stats-admin@example.ru", telegramUsername: "stats_admin", telegramId: "123" })
      .where(eq(user.id, legacyStaff));
    const date = new Date("2026-12-05T10:00:00Z");
    await db.insert(accessPeriod).values([
      "stats-admin@example.ru", "@stats_admin", "tg:123", "@stats_admin",
    ].map((contact) => ({ contact, startsAt: date, endsAt: date, createdAt: date })));

    const stats = await accessMonthlyStats(admin);
    expect(stats).toHaveLength(12);
    expect(stats[0]).toEqual({ month: "2026-12", newcomers: 1, renewals: 2 });
    expect(stats.at(-1)?.month).toBe("2027-11");
    expect(stats.slice(1).every(({ newcomers, renewals }) => newcomers === 0 && renewals === 0)).toBe(true);
  });
});

describe("Роли", () => {
  it("контент-менеджер не видит доступы, настройки и матэтисов", async () => {
    const message = "Доступно только администратору";
    await expect(listAccessForAdmin(manager)).rejects.toThrow(message);
    await expect(getAccessCardForAdmin(manager, anna.email)).rejects.toThrow(message);
    await expect(extendAccess(manager, anna.email, { months: 1 })).rejects.toThrow(message);
    await expect(closeAccess(manager, anna.email)).rejects.toThrow(message);
    await expect(savePersonReach(manager, anna.email, { preferred: "telegram" })).rejects.toThrow(message);
    await expect(accessMonthlyStats(manager)).rejects.toThrow(message);
    await expect(getAccessSettingsForAdmin(manager)).rejects.toThrow(message);
    await expect(getStudentForAdmin(manager, admin)).rejects.toThrow(message);
  });

  it("обычный человек не может открыть доступ сам себе", async () => {
    const person = await registerAnna();
    await expect(extendAccess(person.id, anna.email, { months: 1 })).rejects.toThrow("Доступно только администратору");
  });
});

it("удаляет только подтверждённый профиль вместе с доступом и тестом", async () => {
  const old = await registerAnna();
  const nextId = await createTelegramPerson("Анна", "123", "anna_new");
  await saveMyTypeTest(old.id, { group1: "А", group2: "2" });
  await saveMyTypeTest(nextId, { group1: "В", group2: "2" });
  await extendAccess(admin, old.email, { months: 1 }, jan10);
  await extendAccess(admin, "@anna_new", { months: 1 }, jan10);
  await expect(deleteMatetisProfile(manager, old.email, old.id)).rejects.toThrow("администратору");
  await expect(deleteMatetisProfile(admin, old.email, nextId)).rejects.toThrow("Карточка изменилась");
  await deleteMatetisProfile(admin, old.email, old.id);
  expect(await getAccessCardForAdmin(admin, old.email, jan10)).toMatchObject({ userId: null, periods: [], status: { kind: "none" } });
  expect(await getAccessCardForAdmin(admin, "@anna_new", jan10)).toMatchObject({ userId: nextId, status: { kind: "active" } });
  const visible = await listAccessForAdmin(admin, "", jan10);
  expect(visible.some(({ contact }) => contact === old.email)).toBe(false);
  expect(visible.find(({ contact }) => contact === "@anna_new")?.typeId).toBe("t2");
});
