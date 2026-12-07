import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { demoProgram } from "@/entities/program";

import { useMyProgram } from "../api/program-api";
import { ProgramPage } from "./program-page";

vi.mock("next/navigation", () => ({ usePathname: () => "/program" }));
vi.mock("../api/program-api", () => ({ useMyProgram: vi.fn() }));

it("оставляет отмеченное видео до конца недели", () => {
  const program = demoProgram();
  program.elementVideo = { videoUrl: "https://youtu.be/example", body: "", seen: true, seenThisWeek: true };

  const model: ReturnType<typeof useMyProgram> = {
    state: { status: "ready", program },
    actionError: null,
    companionScreen: null,
    markCompanionSeen: vi.fn(),
    setDone: vi.fn(),
    markElementVideoSeen: vi.fn(),
    markWelcomeVideoSeen: vi.fn(),
  };
  vi.mocked(useMyProgram).mockReturnValue(model);
  const currentWeek = renderToStaticMarkup(createElement(ProgramPage)).replace(/\u00a0/g, " ");
  expect(currentWeek).toContain("Видео по стихии");
  expect(currentWeek).toMatch(/<[^>]+(?=[^>]*aria-label="Видео по стихии[^"]+")(?=[^>]*aria-checked="true")[^>]*>/);
  expect(currentWeek).toContain("Видео доступно в Библиотеке до конца стихии");
  expect(currentWeek.match(/>На стихию</g)).toHaveLength(1);

  vi.mocked(useMyProgram).mockReturnValue({
    ...model,
    state: { status: "ready", program: { ...program, elementVideo: { ...program.elementVideo, seenThisWeek: false } } },
  });
  expect(renderToStaticMarkup(createElement(ProgramPage)).replace(/\u00a0/g, " ")).not.toContain("Видео по стихии");
});
