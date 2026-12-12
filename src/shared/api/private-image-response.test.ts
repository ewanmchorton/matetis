import { expect, it } from "vitest";
import { privateImageResponse } from "./private-image-response";

it("отвечает без тела только для неизменившейся сохранённой иллюстрации", async () => {
  const url = "https://example.invalid/image";
  const picture = { data: Buffer.from("first"), type: "image/png" };
  const initial = privateImageResponse(new Request(url), picture);
  const check = new Request(url, { headers: { "If-None-Match": "W/" + initial.headers.get("etag") } });
  expect(initial.headers.get("vary")).toBe("Cookie");
  const saved = privateImageResponse(check, picture);
  expect(saved.status).toBe(304);
  expect(await saved.text()).toBe("");
  const changed = privateImageResponse(check, { ...picture, data: Buffer.from("replacement") });
  expect(changed.status).toBe(200);
  expect(await changed.text()).toBe("replacement");
});
