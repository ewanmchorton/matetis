import { expect, it } from "vitest";

import { youTubeEmbedUrl, youTubeThumbnailUrl } from "./youtube";

it.each([
  "https://youtu.be/abcd1234_ef?si=test",
  "https://www.youtube.com/watch?v=abcd1234_ef",
  "https://m.youtube.com/shorts/abcd1234_ef",
  "https://www.youtube.com/live/abcd1234_ef",
])("создаёт обложку и плеер одного ролика из %s", (url) => {
  expect(youTubeThumbnailUrl(url)).toBe("https://i.ytimg.com/vi/abcd1234_ef/hqdefault.jpg");
  expect(youTubeEmbedUrl(url)).toBe("https://www.youtube-nocookie.com/embed/abcd1234_ef");
});

it("не строит обложку для стороннего адреса и пустой ссылки", () => {
  expect(youTubeThumbnailUrl("https://example.com/watch?v=video")).toBeNull();
  expect(youTubeThumbnailUrl("https://www.youtube.com/watch")).toBeNull();
});
