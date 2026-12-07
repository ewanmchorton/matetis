import { describe, expect, it } from "vitest";

import { pushPayload } from "./payload";

const base = "https://matetis.ru/app";

describe("Текст уведомления для телефона", () => {
  it("передаёт фразу с автором для открытия сразу после нажатия", () => {
    const body = "«Счастье внутри»\nАвтор";
    const payload = pushPayload({ title: "МАТЭТИС", topic: "phrase", body, url: "/program?phraseDay=2026-12-08" }, base);
    const target = new URL(payload.notification.navigate);
    expect(target.searchParams.get("phraseDay")).toBe("2026-12-08");
    expect(Buffer.from(target.searchParams.get("quote")!, "base64url").toString("utf8")).toBe(body);
    expect(payload.url).toBe(base + "/program?phraseDay=2026-12-08");
  });

  it("iPhone показывает уведомление из самого сообщения, без служебного сценария", () => {
    const payload = pushPayload(
      { title: "МАТЭТИС", body: "Практика дня ждёт вас.", url: "/program" },
      base,
    );

    expect(payload.web_push).toBe(8030);
    expect(payload.mutable).toBe(false);
    expect(payload.notification).toMatchObject({
      title: "МАТЭТИС",
      body: "Практика дня ждёт вас.",
      navigate: "https://matetis.ru/app/program",
      icon: "https://matetis.ru/app/icon-192.png",
      silent: false,
      mutable: false,
    });
    // Старый служебный сценарий на телефоне читает эти поля, пока человек не откроет приложение заново.
    expect(payload).toMatchObject({
      title: "МАТЭТИС",
      body: "Практика дня ждёт вас.",
      url: "https://matetis.ru/app/program",
      icon: "https://matetis.ru/app/icon-192.png",
    });
  });

  it("адрес внутри приложения остаётся внутри /app, значок админки тоже", () => {
    const payload = pushPayload(
      {
        title: "МАТЭТИС",
        body: "Новая заявка: Ольга",
        url: "/admin/matetis?filter=request",
        icon: "admin-icon-192.png",
      },
      base,
    );

    expect(payload.notification).toMatchObject({
      navigate: "https://matetis.ru/app/admin/matetis?filter=request",
      icon: "https://matetis.ru/app/admin-icon-192.png",
    });
  });

  it("уже полный адрес не дублирует префикс", () => {
    const payload = pushPayload(
      { title: "МАТЭТИС", body: "Текст", url: "https://matetis.ru/app/program" },
      base,
    );
    expect(payload.notification).toMatchObject({ navigate: "https://matetis.ru/app/program" });
  });
});

it("не дублирует префикс в адресе и значке уведомления", () => {
  const payload = pushPayload({
    title: "МАТЭТИС",
    body: "Текст",
    url: "/app/program?day=1",
    icon: "/app/icon-192.png",
  }, "https://matetis.ru/app");
  expect(payload.url).toBe("https://matetis.ru/app/program?day=1");
  expect(payload.icon).toBe("https://matetis.ru/app/icon-192.png");
});
