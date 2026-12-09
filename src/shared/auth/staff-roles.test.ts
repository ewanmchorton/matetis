import { describe, expect, it } from "vitest";

import { parseStaffRoles, staffRole } from "./staff-roles";

describe("Команда, назначенная заранее", () => {
  const roles = parseStaffRoles(" @Editor:content_manager, Owner@Example.ru:admin, @bad, криво:user ");

  it("сохраняются только почтовые адреса", () => {
    expect([...roles.entries()]).toEqual([
      ["owner@example.ru", "admin"],
    ]);
  });

  it("роль назначается отдельной почте", () => {
    expect(staffRole({ telegramUsername: "Editor" }, roles)).toBeNull();
    expect(staffRole({ telegramId: "123", email: "OWNER@example.ru" }, roles)).toBeNull();
    expect(staffRole({ email: "OWNER@example.ru" }, roles)).toBe("admin");
  });

  it("другой человек и пустая переменная – без роли", () => {
    expect(staffRole({ telegramUsername: "anna_k" }, roles)).toBeNull();
    expect(staffRole({ email: "owner@example.ru" }, parseStaffRoles(undefined))).toBeNull();
  });
});
