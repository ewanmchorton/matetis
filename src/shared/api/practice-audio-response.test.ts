import { expect, it } from "vitest";
import { practiceAudioResponse } from "./practice-audio-response";

it("повторяет проверку без тела и не смешивает байты двух разных записей", async () => {
  const file = { type: "audio/mpeg", data: Buffer.from("12345") };
  const get = (headers: Record<string, string> = {}, audio = file) =>
    practiceAudioResponse(new Request("https://example.invalid/audio", { headers }), audio);
  const tag = get().headers.get("etag")!;
  expect(get({ "if-none-match": tag }).status).toBe(304);
  const range = get({ range: "bytes=1-3", "if-range": tag });
  expect(range.status).toBe(206);
  expect(await range.text()).toBe("234");
  expect(get({ range: "bytes=8-" }).status).toBe(416);
  const changed = get({ range: "bytes=1-3", "if-range": tag }, { ...file, data: Buffer.from("other") });
  expect(changed.status).toBe(200);
  expect(await changed.text()).toBe("other");
});
