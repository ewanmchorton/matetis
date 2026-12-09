import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { request } from "@/shared/api/request";
import { currentSubscription, subscribeDevice } from "@/shared/push/browser";
import { syncGrantedSubscription } from "./device";

vi.mock("@/shared/api/request", () => ({ request: vi.fn() }));
vi.mock("@/shared/push/browser", () => ({
  pushSupported: () => true, currentSubscription: vi.fn(), subscribeDevice: vi.fn(),
}));

const permissionPrompt = vi.fn();
const signal = new AbortController().signal;
const subscription = { toJSON: () => ({ endpoint: "https://push.example/device", keys: {} }) } as PushSubscription;

describe("Автоматическая привязка телефона", () => {
  beforeEach(() => {
    vi.stubGlobal("navigator", { userAgent: "Android", maxTouchPoints: 1 });
    vi.stubGlobal("Notification", { permission: "granted", requestPermission: permissionPrompt });
    vi.mocked(request).mockResolvedValue({ publicKey: "key", remindersEnabled: true });
  });
  afterEach(() => {
    expect(permissionPrompt).not.toHaveBeenCalled();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([true, false])("обновляет адрес на сервере, существующая подписка: %s", async (existing) => {
    vi.mocked(currentSubscription).mockResolvedValue(existing ? subscription : null);
    vi.mocked(subscribeDevice).mockResolvedValue(subscription);
    await syncGrantedSubscription("person", signal);
    expect(subscribeDevice).toHaveBeenCalledTimes(existing ? 0 : 1);
    expect(request).toHaveBeenLastCalledWith("/api/push", {
      method: "POST", body: JSON.stringify({ ...subscription.toJSON(), syncFor: "person" }), signal,
    });
  });
  it.each(["default", "denied"])("при разрешении %s ничего не запрашивает", async permission => {
    vi.stubGlobal("Notification", { permission, requestPermission: permissionPrompt });
    await syncGrantedSubscription("person", signal);
    expect(request).not.toHaveBeenCalled();
  });
  it("учитывает отключённые напоминания", async () => {
    vi.mocked(request).mockResolvedValue({ publicKey: "key", remindersEnabled: false });
    await syncGrantedSubscription("person", signal);
    expect(currentSubscription).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
