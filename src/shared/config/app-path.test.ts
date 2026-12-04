import { describe, expect, it } from "vitest";

import { appPath } from "./app-path";

describe("Адреса МАТЭТИС", () => {
  it.each(["", "/app", "/matetis"])("строит адреса в окружении с префиксом %j", (base) => {
    for (const path of [
      "/",
      "/program?day=1#video",
      "/api/element-image/example",
      "/api/library/cover/book/example",
      "/api/program/practices/example/audio",
      "/manifest.webmanifest",
      "/vendor/pdf.worker.min.mjs",
    ]) {
      const expected = `${base}${path}`;
      expect(appPath(path, base)).toBe(expected);
      expect(appPath(expected, base)).toBe(expected);
    }
  });

  it("различает префикс и начало имени маршрута", () => {
    expect(appPath("/app?preview=1", "/app")).toBe("/app?preview=1");
    expect(appPath("/apple-touch-icon.png", "/app")).toBe("/app/apple-touch-icon.png");
  });

  it("сохраняет внешние и относительные адреса", () => {
    for (const url of ["https://example.com/image.png", "//example.com/image.png", "blob:local", "data:image/png;base64,abc", "#section", "./file.png"]) {
      expect(appPath(url, "/app")).toBe(url);
    }
  });
});
