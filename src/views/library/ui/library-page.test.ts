import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { LibraryPage } from "./library-page";

vi.mock("next/navigation", () => ({ usePathname: () => "/library" }));

it("кладёт фон текущей стихии и обложку ролика уже в первый HTML библиотеки", () => {
  const page = renderToStaticMarkup(createElement(LibraryPage, {
    initialPictures: {
      elementId: "water",
      main: { url: "/api/element-image/main" },
      element: { url: "/api/element-image/water" },
      practice: [],
    },
    initialCatalog: {
      elements: [{ id: "water", videoUrl: "https://youtu.be/abcd1234_ef", body: "", books: [], films: [] }],
      practices: [],
      books: [],
    },
  }));

  expect(page).toMatch(/<link\b(?=[^>]*rel="preload")(?=[^>]*as="image")(?=[^>]*href="\/api\/element-image\/water")/);
  expect(page).toContain("url(/api/element-image/water)");
  expect(page).toContain('src="https://i.ytimg.com/vi/abcd1234_ef/hqdefault.jpg"');
  expect(page).not.toContain("/api/element-image/main");
});
