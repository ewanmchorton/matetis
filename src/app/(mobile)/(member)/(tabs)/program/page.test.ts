import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { demoProgram } from "@/entities/program";
import Program from "./page";

const { hasAccess, getStartedProgram } = vi.hoisted(() => ({
  hasAccess: vi.fn(),
  getStartedProgram: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => new Map() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/program" }));
vi.mock("@/shared/auth/session", () => ({ getCurrentUser: async () => ({ id: "reader" }), isStaticPrototype: false }));
vi.mock("@/entities/access/server", () => ({ hasAccess }));
vi.mock("@/entities/program/server", () => ({ getStartedProgram }));
vi.mock("@/features/phrase-notifications/ui/phrase-notification-card", () => ({ PhraseNotificationCard: () => null }));

it("отдаёт утреннюю практику в HTML до запуска приложения на телефоне", async () => {
  const program = demoProgram();
  program.morning[0].title = "Практика для проверки";
  hasAccess.mockResolvedValue(true);
  getStartedProgram.mockResolvedValue(program);
  expect(renderToStaticMarkup(await Program())).toContain("Практика для проверки");
  expect(getStartedProgram).toHaveBeenCalledWith("reader");
});

it.each([false, true])("отдаёт программу до открытия приветственного видео на телефоне (повтор: %s)", async (replay) => {
  const program = demoProgram();
  program.showWelcomeVideo = true;
  program.welcomeReplay = replay;
  program.welcomeVideo = { videoUrl: "https://youtu.be/abcd1234_ef", body: "" };
  program.morning[0].title = "Утренняя практика";
  hasAccess.mockResolvedValue(true);
  getStartedProgram.mockResolvedValue(program);
  const html = renderToStaticMarkup(await Program());
  expect(html).toContain("Утренняя практика");
  expect(html).not.toContain('aria-label="Приветственное видео"');
});

it("без доступа не загружает личную программу", async () => {
  getStartedProgram.mockClear();
  hasAccess.mockResolvedValue(false);
  await Program();
  expect(getStartedProgram).not.toHaveBeenCalled();
});
