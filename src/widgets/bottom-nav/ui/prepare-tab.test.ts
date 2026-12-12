import { afterEach, expect, it, vi } from "vitest";
import { request } from "@/shared/api/request";
import { prepareTab } from "./prepare-tab";

vi.mock("@/shared/api/request", () => ({ request: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(["together", "library", "profile"] as const)("ждёт готовую картинку перед открытием %s из памяти", async tab => {
  const decodes: (() => void)[] = [];
  vi.stubGlobal("Image", class {
    decode() { return new Promise<void>(resolve => { decodes.push(resolve); }); }
  });
  const entries = new Map<string, unknown>([
    [tab, { status: "ready", data: { me: { companionStage: 1 } }, pictures: { main: { url: "/season.webp" } } }],
    ["journal", { status: "ready", notes: [] }],
    [`matetis-screen-background:${tab}`, { status: "ready", image: "/season.webp" }],
  ]);
  let finished = false;
  const opening = prepareTab(tab, {
    read: <T,>(key: string) => entries.get(key) as T | undefined,
    save: (key, value) => entries.set(key, value),
  }, new AbortController().signal).then(() => { finished = true; });
  await vi.waitFor(() => expect(decodes).toHaveLength(tab === "profile" ? 2 : 1));
  expect(finished).toBe(false);
  expect(request).not.toHaveBeenCalled();
  for (const decode of decodes) decode();
  await opening;
  expect(finished).toBe(true);
});
