import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { tryAppUpdate } from "./app-update";

const reload = vi.fn();
const page = { pathname: "/program", reload };
const media = { paused: true, ended: false, currentTime: 0 };
const doc = { visibilityState: "visible", querySelector: vi.fn(), querySelectorAll: () => [media] };

beforeEach(() => {
  vi.clearAllMocks();
  page.pathname = "/program";
  media.paused = true;
  media.currentTime = 0;
  doc.visibilityState = "visible";
  doc.querySelector.mockReturnValue(null);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("location", page);
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("window", new EventTarget());
  const store = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (key: string) => store.get(key), setItem: (key: string, value: string) => store.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());

it("обновляется один раз при новой сборке, на старом сервере без версии ничего не делает", () => {
  tryAppUpdate("a", undefined);
  tryAppUpdate("a", "a");
  tryAppUpdate("", "b");
  expect(reload).not.toHaveBeenCalled();
  tryAppUpdate("a", "b");
  tryAppUpdate("a", "b");
  expect(reload).toHaveBeenCalledTimes(1);
});

it("не прерывает запись в дневнике, чтение, медитацию или сохранение", () => {
  for (const path of ["/profile/journal", "/practice/123", "/navigator", "/profile"]) {
    page.pathname = path;
    tryAppUpdate("a", "b");
  }
  page.pathname = "/program";
  media.paused = false;
  tryAppUpdate("a", "b");
  media.paused = true;
  media.currentTime = 25;
  tryAppUpdate("a", "b");
  media.currentTime = 0;
  doc.querySelector.mockReturnValueOnce({});
  tryAppUpdate("a", "b");
  window.addEventListener("matetis-before-update", event => event.preventDefault(), { once: true });
  tryAppUpdate("a", "b");
  expect(reload).not.toHaveBeenCalled();
  tryAppUpdate("a", "b");
  expect(reload).toHaveBeenCalledTimes(1);
});

it("ждёт возврата на экран и восстановления сети", () => {
  doc.visibilityState = "hidden";
  tryAppUpdate("a", "b");
  doc.visibilityState = "visible";
  vi.stubGlobal("navigator", { onLine: false });
  tryAppUpdate("a", "b");
  expect(reload).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", { onLine: true });
  tryAppUpdate("a", "b");
  expect(reload).toHaveBeenCalledTimes(1);
});
