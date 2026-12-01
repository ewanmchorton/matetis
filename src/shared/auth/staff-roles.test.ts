import { describe, expect, it } from "vitest";

import { parseStaffRoles, staffRole } from "./staff-roles";

describe("Команда, назначенная заранее", () => {
  const roles = parseStaffRoles(" @Editor:content_manager, Owner@Example.ru:admin, @bad, криво:user ");

  it("ник и почта читаются строчными, неверные записи пропускаются", () => {
    expect([...roles.entries()]).toEqual([
      ["@editor", "content_manager"],
      ["owner@example.ru", "admin"],
    ]);
  });

  it("роль находится по нику или по почте", () => {
    expect(staffRole({ telegramUsername: "Editor" }, roles)).toBe("content_manager");
    expect(staffRole({ email: "OWNER@example.ru" }, roles)).toBe("admin");
  });

  it("другой человек и пустая переменная – без роли", () => {
    expect(staffRole({ telegramUsername: "anna_k" }, roles)).toBeNull();
    expect(staffRole({ email: "owner@example.ru" }, parseStaffRoles(undefined))).toBeNull();
  });
});
