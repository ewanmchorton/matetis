import { createElement, isValidElement } from "react";
import { expect, it, vi } from "vitest";
import { getMyCurrentType } from "@/entities/type-test-attempt/server";
import { getCurrentUser } from "@/shared/auth/session";
import { LaunchSplash } from "@/shared/ui/launch-splash/launch-splash";
import ProgramLayout from "./layout";

vi.mock("@/entities/type-test-attempt/server", () => ({ getMyCurrentType: vi.fn() }));
vi.mock("@/shared/auth/session", () => ({ isStaticPrototype: false, getCurrentUser: vi.fn() }));

const children = createElement("main");
const user = { id: "reader" };

it("не включает заставку для гостя", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(null);
  expect(await ProgramLayout({ children, params: Promise.resolve({}) })).toBe(children);
});

it.each([false, true])("учитывает сохранённый результат теста: %s", async (passed) => {
  vi.mocked(getCurrentUser, { partial: true }).mockResolvedValue(user);
  vi.mocked(getMyCurrentType, { partial: true }).mockResolvedValue(passed ? { name: "Целитель" } : null);
  const screen = await ProgramLayout({ children, params: Promise.resolve({}) });
  expect(isValidElement(screen) && screen.type === LaunchSplash).toBe(passed);
  expect(getMyCurrentType).toHaveBeenLastCalledWith(user.id);
});
