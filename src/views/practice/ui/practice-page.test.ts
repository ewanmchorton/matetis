import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { demoProgram } from "@/entities/program";
import { request } from "@/shared/api/request";
import { useBackgroundSave, usePendingSaves, useRemembered } from "@/shared/lib/tab-memory";
import { BackButton } from "@/shared/ui/back-button";
import { FullscreenVideo } from "@/shared/ui/fullscreen-video";

import { PracticePage } from "./practice-page";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/shared/api/request", () => ({ request: vi.fn() }));
vi.mock("@/shared/lib/tab-memory", async (original) => ({
  ...await original<typeof import("@/shared/lib/tab-memory")>(),
  useBackgroundSave: vi.fn(),
  usePendingSaves: vi.fn(() => []),
  useRemembered: vi.fn(),
}));
vi.mock("@/shared/ui/fullscreen-video", () => ({ FullscreenVideo: vi.fn(() => null) }));
vi.mock("@/shared/ui/back-button", () => ({ BackButton: vi.fn(() => null) }));
vi.mock("@/widgets/screen-layout", () => ({
  ScreenLayout: ({ children, actions }: { children: ReactNode; actions: ReactNode }) => [children, actions],
}));

it("досмотр зарядки сохраняется, даже если вернуться в программу до ответа сервера", async () => {
  const program = demoProgram();
  const charge = program.weekly.find((practice) => practice.id === "full-exercise")!;
  charge.videoUrl = "https://youtu.be/example";
  const save = vi.fn<ReturnType<typeof useBackgroundSave>>();
  vi.mocked(useBackgroundSave).mockReturnValue(save);
  vi.mocked(useRemembered).mockReturnValue({ program });
  renderToStaticMarkup(createElement(PracticePage, { practiceId: charge.id }));

  expect(save).not.toHaveBeenCalled();
  vi.mocked(FullscreenVideo).mock.calls[0][0].onEnded!();
  vi.mocked(BackButton).mock.calls[0][0].onClick!();
  expect(push).toHaveBeenCalledWith("/program");
  expect(save).toHaveBeenCalledTimes(1);
  const [key, persist] = save.mock.calls[0];
  expect(key).toBe("done:full-exercise");
  await persist();
  expect(request).toHaveBeenCalledWith("/api/program/practices/full-exercise", expect.objectContaining({
    method: "POST", body: JSON.stringify({ done: true }),
  }));
});

it.each([
  { doneOn: null, saves: [], disabled: false },
  { doneOn: null, saves: ["done:full-exercise"], disabled: true },
  { doneOn: "2026-12-07", saves: [], disabled: true },
])("отметка зарядки в карточке: $doneOn, $saves", ({ doneOn, saves, disabled }) => {
  const program = demoProgram();
  const charge = program.weekly.find((practice) => practice.id === "full-exercise")!;
  charge.doneOn = doneOn;
  vi.mocked(useRemembered).mockReturnValue({ program });
  vi.mocked(usePendingSaves).mockReturnValue(saves);
  const html = renderToStaticMarkup(createElement(PracticePage, { practiceId: charge.id }));
  const button = html.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*?Выполнено<\/button>/)?.[0];
  expect(button).toBeDefined();
  expect(button!.includes("disabled=")).toBe(disabled);
  expect(button!.includes("<svg")).toBe(disabled);
});

it("показывает качество, общее задание и один отрывок под ним", () => {
  const program = demoProgram();
  const meditation = program.weekly[0];
  meditation.body = "1. Начало\n2. Продолжение";
  meditation.strength = { quality: "Тактичность", excerpt: { title: "Глава", body: "Текст отрывка" } };
  vi.mocked(useRemembered).mockReturnValue({ program });
  const html = renderToStaticMarkup(createElement(PracticePage, { practiceId: meditation.id }));
  expect(html.replace(/\s+/g, " ")).toMatch(/Тактичность.*Начало.*Продолжение.*Глава.*Текст отрывка.*Выполнено/);
});
