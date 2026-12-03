import { describe, expect, it } from "vitest";

import { avatarLetter, merkabaLook } from "./merkaba";

describe("кружок-меркаба", () => {
  it("у каждого типа своя меркаба, без типа – Целитель", () => {
    expect(merkabaLook("t1").file).toBe("healer");
    expect(merkabaLook("t3")).toEqual({ file: "leader", ink: "#032D6E", glow: "#E5F0FB" });
    expect(merkabaLook("t7").file).toBe("radikal");
    expect(merkabaLook("t8").file).toBe("perfictionist");
    expect(merkabaLook("t12").ink).toBe("#3F2146");
    expect(merkabaLook(null).file).toBe("healer");
  });

  it("буква – первая в имени, широкие помечаются", () => {
    expect(avatarLetter("марина")).toEqual({ letter: "М", wide: false });
    expect(avatarLetter("  юлия")).toEqual({ letter: "Ю", wide: true });
    expect(avatarLetter("  ")).toBeNull();
  });
});
