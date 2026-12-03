import { afterEach, describe, expect, it } from "vitest";

import { emailAssetUrl, signInCodeHtml, signInCodeText } from "./sign-in-code-email";

describe("Письмо с кодом входа", () => {
  afterEach(() => {
    delete process.env.BETTER_AUTH_URL;
    delete process.env.NEXT_PUBLIC_BASE_PATH;
  });

  it("код остаётся шестью цифрами без пробелов, пояснение совпадает с макетом", () => {
    const html = signInCodeHtml("654321", 15);
    expect(html).toMatch(/\n\s*654321\n/);
    expect(html).not.toContain("6 5 4 3 2 1");
    expect(html).toContain("Ваш код для входа:");
    expect(html).toContain("Код действует 15 минут. Если вы не входили в МАТЭТИС, просто удалите это письмо.");
    expect(html).toContain('alt="МАТЭТИС"');
    expect(html).toContain('alt="Стеклянная скульптура"');
    expect(html).toContain("#FAF7F2");
    expect(html).toContain("#E8E1D6");
    expect(html).toContain('align="left"');
    expect(html).toContain("max-width:480px");
    expect(html).not.toContain("width:100%");
    expect(signInCodeText("654321", 15)).toContain("654321");
  });

  it("картинки берутся с адреса сайта", () => {
    process.env.BETTER_AUTH_URL = "https://matetis.ru";
    process.env.NEXT_PUBLIC_BASE_PATH = "/app";
    expect(emailAssetUrl("matetis-logo.png")).toBe("https://matetis.ru/app/email/matetis-logo.png");
    expect(signInCodeHtml("111111", 15)).toContain("https://matetis.ru/app/email/matetis-sculpture.png");
  });
});
