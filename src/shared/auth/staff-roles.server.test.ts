import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { db, user } from "@/shared/db";
import { clearDatabase, createPerson, createTelegramPerson } from "../../../tests/people";

import { assertAdmin, assertStaff } from "./assert-admin";
import { auth } from "./server";

const roleOf = async (id: string) => (await db.select({ role: user.role }).from(user).where(eq(user.id, id)))[0]?.role;

describe("Назначенная команда получает роль при входе", () => {
  const savedOwners = process.env.OWNER_ADMINS;
  const savedStaff = process.env.STAFF_ROLES;
  beforeEach(async () => {
    await clearDatabase();
    process.env.OWNER_ADMINS = "";
    process.env.STAFF_ROLES = "@editor:content_manager, editor@example.ru:content_manager, lead@example.ru:admin";
  });
  afterEach(() => {
    process.env.OWNER_ADMINS = savedOwners;
    process.env.STAFF_ROLES = savedStaff;
  });

  it("служебные роли назначаются по почте, Telegram остаётся входом участника", async () => {
    const byTelegram = await createTelegramPerson("Редактор", "555", "editor");
    const editor = await createPerson("Редактор", "user", "editor@example.ru");
    const lead = await createPerson("Руководитель", "user", "lead@example.ru");
    const context = await auth.$context;
    await context.internalAdapter.createSession(byTelegram);
    await context.internalAdapter.createSession(editor);
    await context.internalAdapter.createSession(lead);
    expect(await roleOf(byTelegram)).toBe("user");
    expect(await roleOf(editor)).toBe("content_manager");
    expect(await roleOf(lead)).toBe("admin");
  });

  it("старая роль Telegram не открывает админку и снимается при входе", async () => {
    const id = await createTelegramPerson("Участник", "101", "old_admin");
    await db.update(user).set({ role: "admin" }).where(eq(user.id, id));
    await expect(assertAdmin(id)).rejects.toThrow("Доступно только администратору");
    await expect(assertStaff(id)).rejects.toThrow("Доступно только сотрудникам");
    await (await auth.$context).internalAdapter.createSession(id);
    expect(await roleOf(id)).toBe("user");
  });

  it("владелец остаётся администратором, даже если в команде указана другая роль", async () => {
    process.env.OWNER_ADMINS = "editor@example.ru";
    const editor = await createPerson("Редактор", "user", "editor@example.ru");
    await (await auth.$context).internalAdapter.createSession(editor);
    expect(await roleOf(editor)).toBe("admin");
  });
});
