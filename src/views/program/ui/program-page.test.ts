import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { demoProgram } from "@/entities/program";

import { useMyProgram } from "../api/program-api";
import { ProgramPage } from "./program-page";

vi.mock("next/navigation", () => ({ usePathname: () => "/program" }));
vi.mock("../api/program-api", () => ({ useMyProgram: vi.fn() }));

it("оставляет отмеченное видео до следующего открытия программы", () => {
  const program = demoProgram();
  program.elementVideo = { videoUrl: "https://youtu.be/example", body: "", seen: true };

  const model: ReturnType<typeof useMyProgram> = {
    state: { status: "ready", program },
    actionError: null,
    companionScreen: null,
    markCompanionSeen: vi.fn(),
    setDone: vi.fn(),
    completedElementVideoThisVisit: true,
    markElementVideoSeen: vi.fn(),
    markWelcomeVideoSeen: vi.fn(),
  };
  vi.mocked(useMyProgram).mockReturnValue(model);
  const currentVisit = renderToStaticMarkup(createElement(ProgramPage)).replace(/\u00a0/g, " ");
  expect(currentVisit).toContain("Видео по стихии");
  expect(currentVisit).toMatch(/<[^>]+(?=[^>]*aria-label="Видео по стихии[^"]+")(?=[^>]*aria-checked="true")[^>]*>/);
  expect(currentVisit.match(/>На стихию</g)).toHaveLength(1);

  vi.mocked(useMyProgram).mockReturnValue({ ...model, completedElementVideoThisVisit: false });
  expect(renderToStaticMarkup(createElement(ProgramPage)).replace(/\u00a0/g, " ")).not.toContain("Видео по стихии");
});
