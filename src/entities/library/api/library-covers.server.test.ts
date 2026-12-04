import { rm } from "node:fs/promises";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { clearDatabase, createPerson } from "../../../../tests/people";

import { addRecommendation, deleteLibraryPractice, deleteRecommendation, libraryCatalog, readLibraryCover, readPracticeImage, saveBookCover, saveLibraryPractice, saveRecommendationCover } from "./library-content.server";

const png = new File([Uint8Array.from([1, 2, 3, 4])], "cover.png", { type: "image/png" });
const coverDir = path.resolve("private/library-covers");

describe("Обложки библиотеки", () => {
  const files: string[] = [];

  afterEach(async () => {
    await Promise.all(files.map((name) => rm(path.join(coverDir, name), { force: true })));
    files.length = 0;
    await clearDatabase();
  });

  it("картинка сохраняется у книги и фильма на стихии и у книги в разделе", async () => {
    const manager = await createPerson("Мария", "content_manager");
    await addRecommendation(manager, { elementId: "metal", kind: "film", title: "Пробный фильм" });
    const film = (await libraryCatalog()).elements.find((element) => element.id === "metal")?.films.find((item) => item.title === "Пробный фильм");
    expect(film?.coverUrl).toBeNull();

    const saved = (await saveRecommendationCover(manager, { id: film?.id, file: png })).elements
      .find((element) => element.id === "metal")
      ?.films.find((item) => item.id === film?.id);
    files.push(`recommendation-${film?.id}.png`);
    expect(saved?.coverUrl).toContain(`/api/library/cover/recommendation/${film?.id}?v=`);
    const picture = await readLibraryCover("recommendation", film?.id ?? "");
    expect(picture?.type).toBe("image/png");
    expect(picture?.data.byteLength).toBe(4);

    await saveBookCover(manager, { id: "antarova-epub", file: png });
    files.push("book-antarova-epub.png");
    const book = (await libraryCatalog()).books.find((item) => item.id === "antarova-epub");
    expect(book?.coverUrl).toContain("/api/library/cover/book/antarova-epub?v=");
    expect((await readLibraryCover("book", "antarova-epub"))?.data.byteLength).toBe(4);

    await deleteRecommendation(manager, film?.id);
    expect(await readLibraryCover("recommendation", film?.id ?? "")).toBeNull();
  });

  it("обычный человек обложку поставить не может", async () => {
    const anna = await createPerson("Анна");
    await expect(saveBookCover(anna, { id: "antarova-epub", file: png })).rejects.toThrow("Доступно только сотрудникам");
  });
});


it("текстовую практику можно сохранить без картинки, добавить картинку и убрать её", async () => {
  const manager = await createPerson("Мария", "content_manager");
  const input = { title: "Текстовая практика", kind: "text", body: "Первый абзац.\nВторой абзац." };
  const catalog = await saveLibraryPractice(manager, input);
  const practice = catalog.practices.find((item) => item.title === input.title);
  if (!practice) throw new Error("Практика не сохранена");
  const { id } = practice;
  try {
    expect(practice).toMatchObject({ kind: "text", body: input.body });
    expect(practice.imageUrl).toBeUndefined();
    await saveLibraryPractice(manager, { ...input, id, image: png });
    expect((await libraryCatalog()).practices.find((item) => item.id === id)?.imageUrl)
      .toContain(`/api/library/practice-image/${id}?v=`);
    expect((await readPracticeImage(id))?.data.byteLength).toBe(4);
    await saveLibraryPractice(manager, { ...input, id, removeImage: "1" });
    expect(await readPracticeImage(id)).toBeNull();
  } finally {
    await deleteLibraryPractice(manager, id);
    await clearDatabase();
  }
});
