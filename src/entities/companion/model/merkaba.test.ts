import { describe, expect, it } from "vitest";

import { avatarLetter, merkabaLook } from "./merkaba";

describe("кружок-меркаба", () => {
  it("у Целителя и Лидера свои цвета, у остальных – Целитель", () => {
    expect(merkabaLook("t1").file).toBe("healer");
    expect(merkabaLook("t3")).toEqual({ file: "leader", ink: "#002868", glow: "#E8F4FF" });
    expect(merkabaLook("t7").file).toBe("healer");
    expect(merkabaLook(null).ink).toBe("#432960");
  });

  it("буква – первая в имени, широкие помечаются", () => {
    expect(avatarLetter("марина")).toEqual({ letter: "М", wide: false });
    expect(avatarLetter("  юлия")).toEqual({ letter: "Ю", wide: true });
    expect(avatarLetter("  ")).toBeNull();
  });
});
