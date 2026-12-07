import { rm } from "node:fs/promises";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { clearDatabase, createPerson } from "../../../../tests/people";

import { addLibraryBook, addRecommendation, deleteLibraryBook, deleteLibraryPractice, deleteRecommendation, findLibraryBook, libraryCatalog, readLibraryCover, reorderLibraryPractices, readPracticeImage, saveBookCover, saveLibraryPractice, saveRecommendationCover } from "./library-content.server";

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

    const catalog = await addLibraryBook(manager, {
      title: "Тестовая книга",
      author: "Автор",
      file: new File(["%PDF-1.7"], "test.pdf"),
    });
    const book = catalog.books.find((item) => item.title === "Тестовая книга");
    if (!book) throw new Error("Книга не добавлена");
    try {
      expect(book).toMatchObject({ format: "pdf", ready: true, coverUrl: null });
      expect((await findLibraryBook(book.id))?.fileName).toBe(`${book.id}.pdf`);
      const updated = (await saveBookCover(manager, { id: book.id, file: png })).books;
      expect(updated.find((item) => item.id === book.id)?.coverUrl).toContain(`/api/library/cover/book/${book.id}?v=`);
      expect((await readLibraryCover("book", book.id))?.data.byteLength).toBe(4);
    } finally {
      await deleteLibraryBook(manager, book.id);
    }
    expect(await findLibraryBook(book.id)).toBeNull();
    expect((await libraryCatalog()).books.some((item) => item.id === book.id)).toBe(false);
    expect(await readLibraryCover("book", book.id)).toBeNull();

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


it("приветствие по умолчанию последнее, перестановка сохраняется, неполный список отклоняется", async () => {
  const manager = await createPerson("Мария", "content_manager");
  await saveLibraryPractice(manager, { title: "Первая практика", kind: "text", body: "Текст" });
  await saveLibraryPractice(manager, { title: "Вторая практика", kind: "text", body: "Текст" });
  const original = (await libraryCatalog()).practices.map(({ id }) => id);

  try {
    expect(original.at(-1)).toBe("welcome");
    const reordered = ["welcome", ...original.filter((id) => id !== "welcome").reverse()];
    await reorderLibraryPractices(manager, reordered);
    expect((await libraryCatalog()).practices.map(({ id }) => id)).toEqual(reordered);
    await expect(reorderLibraryPractices(manager, ["welcome"])).rejects.toThrow("Список практик изменился");
    expect((await libraryCatalog()).practices.map(({ id }) => id)).toEqual(reordered);
  } finally {
    for (const id of original.filter((id) => id !== "welcome")) await deleteLibraryPractice(manager, id);
    await clearDatabase();
  }
});
