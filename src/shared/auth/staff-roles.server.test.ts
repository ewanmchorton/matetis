import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { db, user } from "@/shared/db";
import { clearDatabase, createPerson, createTelegramPerson } from "../../../tests/people";

import { auth } from "./server";

const roleOf = async (id: string) => (await db.select({ role: user.role }).from(user).where(eq(user.id, id)))[0]?.role;

describe("Назначенная команда получает роль при входе", () => {
  const savedOwners = process.env.OWNER_ADMINS;
  const savedStaff = process.env.STAFF_ROLES;
  beforeEach(async () => {
    await clearDatabase();
    process.env.OWNER_ADMINS = "";
    process.env.STAFF_ROLES = "@editor:content_manager, lead@example.ru:admin";
  });
  afterEach(() => {
    process.env.OWNER_ADMINS = savedOwners;
    process.env.STAFF_ROLES = savedStaff;
  });

  it("контент-менеджер по нику и администратор по почте", async () => {
    const editor = await createTelegramPerson("Редактор", "555", "editor");
    const lead = await createPerson("Руководитель", "user", "lead@example.ru");
    const context = await auth.$context;
    await context.internalAdapter.createSession(editor);
    await context.internalAdapter.createSession(lead);
    expect(await roleOf(editor)).toBe("content_manager");
    expect(await roleOf(lead)).toBe("admin");
  });

  it("владелец остаётся администратором, даже если в команде указана другая роль", async () => {
    process.env.OWNER_ADMINS = "@editor";
    const editor = await createTelegramPerson("Редактор", "555", "editor");
    await (await auth.$context).internalAdapter.createSession(editor);
    expect(await roleOf(editor)).toBe("admin");
  });
});
