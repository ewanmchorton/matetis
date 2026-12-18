import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { localHour } from "@/entities/daily-phrase";
import { demoProgram } from "@/entities/program";

import { useMyProgram } from "../api/program-api";
import { ProgramPage } from "./program-page";

vi.mock("next/navigation", () => ({ usePathname: () => "/program" }));
vi.mock("../api/program-api", () => ({ useMyProgram: vi.fn() }));

function modelFor(program: ReturnType<typeof demoProgram>): ReturnType<typeof useMyProgram> {
  return {
    state: { status: "ready", program },
    actionError: null,
    companionScreen: null,
    markCompanionSeen: vi.fn(),
    setDone: vi.fn(),
    markElementVideoSeen: vi.fn(),
    markWelcomeVideoSeen: vi.fn(),
  };
}

it("после чтения показывает полное задание в ссылке на послание, без задания сохраняет заголовок", () => {
  const program = demoProgram();
  const navigator = program.navigator!;
  navigator.read = false;
  navigator.title = "Заголовок послания";
  navigator.task = "Первая строка.\nВторая строка целиком.";
  vi.mocked(useMyProgram).mockReturnValue(modelFor(program));
  const render = () => renderToStaticMarkup(createElement(ProgramPage)).replace(/\u00a0/g, " ");
  const before = render();
  expect(before).toContain(navigator.title);
  expect(before).not.toContain(navigator.task);

  navigator.read = true;
  const after = render();
  expect(after).toContain(navigator.task);
  expect(after).not.toContain(navigator.title);
  const card = after.split("</a>").find((link) => link.includes('href="/navigator'));
  expect(card).toContain(navigator.task);
  expect(card).toContain("Прочитано");

  navigator.task = null;
  expect(render()).toContain(navigator.title);
});

it("оставляет отмеченное видео до конца недели", () => {
  const program = demoProgram();
  program.elementVideo = { videoUrl: "https://youtu.be/example", body: "", seen: true, seenThisWeek: true };

  const model = modelFor(program);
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

it.each([[4, "4 недели"], [6, "6 недель"], [null, "На всю стихию"]] as const)(
  "показывает срок медитации и частоту зарядки: %s", (weeks, label) => {
    const program = demoProgram();
    program.weekly[0].strength = undefined;
    program.weekly[0].title = "Медитация на слабую стихию";
    program.weekly[0].meditationWeeks = weeks;
    program.weekly[1].hasVideo = true;
    vi.mocked(useMyProgram).mockReturnValue(modelFor(program));
    const page = renderToStaticMarkup(createElement(ProgramPage)).replace(/\u00a0/g, " ");
    expect(page).toContain(label);
    expect(page).toContain("Раз в неделю");
  },
);

it.each([
  [0, "3 раза в неделю"],
  [1, "Вернитесь ещё дважды"],
  [2, "Вернитесь ещё раз"],
  [3, "Возвращайтесь по отклику"],
] as const)("подпись медитации после %i дней", (count, label) => {
  const program = demoProgram();
  program.weekly[0].strengthDays = program.week.slice(0, count).map(row => row.day);
  vi.mocked(useMyProgram).mockReturnValue(modelFor(program));
  expect(renderToStaticMarkup(createElement(ProgramPage))).toContain(label);
});

it("скрывает число недель медитации на качество персональной силы", () => {
  const program = demoProgram();
  program.weekly[0].meditationWeeks = 4;
  vi.mocked(useMyProgram).mockReturnValue(modelFor(program));
  const page = renderToStaticMarkup(createElement(ProgramPage)).replace(/\u00a0/g, " ");
  expect(page).toContain("Медитация на качество персональной силы");
  expect(page).not.toContain("4 недели");
});

it.each([
  ["UTC", "Доброе утро"],
  ["Europe/Minsk", "Добрый день"],
  ["Asia/Tokyo", "Добрый вечер"],
  ["Pacific/Auckland", "Доброй ночи"],
])("первое приветствие совпадает на сервере и телефоне для %s", (zone, greeting) => {
  const now = new Date("2026-12-18T11:54:00Z");
  const program = demoProgram(now);
  program.timeZone = zone;
  program.person.name = "Ваня";
  vi.mocked(useMyProgram).mockReturnValue(modelFor(program));
  const initialHour = localHour(now, program.timeZone);
  const render = () => renderToStaticMarkup(createElement(ProgramPage, { initialProgram: program, initialHour }))
    .replace(/\u00a0/g, " ").match(/<h1[^>]*>(.*?)<\/h1>/)?.[1];
  const clock = vi.spyOn(Date.prototype, "getHours");
  try {
    clock.mockReturnValue(now.getUTCHours());
    const server = render();
    expect(server).toContain(greeting + ", Ваня");
    clock.mockReturnValue(initialHour);
    expect(render()).toBe(server);
    // Даже если за время загрузки пересекли границу смены приветствия.
    clock.mockReturnValue(12);
    expect(render()).toBe(server);
  } finally {
    clock.mockRestore();
  }
});
