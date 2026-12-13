import { describe, expect, it } from "vitest";

import { demoProgram } from "./demo-program";
import { awarenessPreview, isAudioPractice, isAwarenessPractice, numberedSteps, opensPracticeScreen } from "./practice-screen";

describe("экран практики", () => {
  it("выбирает экран чтения по разделу программы независимо от заголовка", () => {
    const program = demoProgram();
    const item = { ...program.awareness[0], title: "Сила мысли" };
    expect(isAwarenessPractice({ awareness: [item] }, item.id)).toBe(true);
    expect(isAwarenessPractice(program, program.morning[0].id)).toBe(false);
  });

  it("пронумерованный текст превращается в шаги без номеров", () => {
    expect(numberedSteps("1. Закрываю глаза.\n2. Благодарю Космос и Землю.\n")).toEqual([
      "Закрываю глаза.",
      "Благодарю Космос и Землю.",
    ]);
  });

  it("обычный текст остаётся абзацем", () => {
    expect(numberedSteps("Перед сном отмотать кинопленку дня.")).toBeNull();
    expect(numberedSteps("1. Первый шаг.\nИ просто строка.")).toBeNull();
  });

  it("на карточке – первое предложение, длинное обрезается по словам", () => {
    expect(awarenessPreview("Короткое предложение. Дальше ещё текст.")).toBe("Короткое предложение.");
    const preview = awarenessPreview(demoProgram().awareness[0].body);
    expect(preview).toBe(
      "Как врач, имеющий всегда наготове инструмент для непредвиденных случаев…",
    );
  });

  it("ежедневная практика с видео открывается на своём экране", () => {
    const practice = { ...demoProgram().morning[1], hasVideo: true, videoUrl: "https://youtu.be/abcd1234_ef" };
    expect(opensPracticeScreen(practice)).toBe(true);
  });

  it("текстовая зарядка доступна без видео, а аудиопрактика сохраняет плеер", () => {
    const [smile, exercise] = demoProgram().morning;
    expect(isAudioPractice(smile)).toBe(true);
    expect(opensPracticeScreen({ ...exercise, hasAudio: false, hasVideo: false, body: "Шаг 1" })).toBe(true);
    expect(opensPracticeScreen({ ...exercise, hasAudio: false, hasVideo: false, body: " " })).toBe(false);
  });
});
