import { expect, it, vi } from "vitest";

import { GET } from "./route";

const { pictures } = vi.hoisted(() => ({ pictures: vi.fn() }));
vi.mock("@/entities/element/server", () => ({ currentElementPictures: pictures }));
vi.mock("@/entities/program/server", () => ({ getMyNavigator: () => ({ title: "Послание" }) }));
vi.mock("@/shared/api/route-helpers", () => ({
  withPaidUser: (handler: (user: { id: string }) => Promise<unknown>) => handler({ id: "reader" }),
}));

it("Навигатор при повторном входе получает тот же фон текущей стихии", async () => {
  const practice = [{ url: "/first" }, { url: "/second" }];
  pictures.mockResolvedValue({ practice, main: { url: "/main" } });
  for (const result of [await GET(), await GET()]) {
    expect(result).toEqual({ title: "Послание", imageSrc: "/first" });
  }
  pictures.mockResolvedValue({ practice: [], main: { url: "/new-season" } });
  expect(await GET()).toMatchObject({ imageSrc: "/new-season" });
});
