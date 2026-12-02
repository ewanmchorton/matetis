import { describe, expect, it } from "vitest";

import { reminderStillDue } from "./reminder-time";

describe("Когда ещё можно прислать напоминание о практике", () => {
  it("утро по умолчанию не раньше 9:00 и догоняется до конца промежутка", () => {
    expect(reminderStillDue(8, 9, 21)).toBe(false);
    expect(reminderStillDue(9, 9, 21)).toBe(true);
    expect(reminderStillDue(12, 9, 21)).toBe(true);
    expect(reminderStillDue(20, 9, 21)).toBe(true);
    expect(reminderStillDue(21, 9, 21)).toBe(false);
  });

  it("вечер в 20:00 можно дослать до конца промежутка, но не после", () => {
    expect(reminderStillDue(19, 20, 21)).toBe(false);
    expect(reminderStillDue(20, 20, 21)).toBe(true);
    expect(reminderStillDue(21, 20, 21)).toBe(false);
  });

  it("если вечер стоит на часе «до», приходит только в этот час", () => {
    expect(reminderStillDue(14, 15, 15)).toBe(false);
    expect(reminderStillDue(15, 15, 15)).toBe(true);
    expect(reminderStillDue(16, 15, 15)).toBe(false);
  });

  it("полночь – только нулевой час, иначе вечер ушёл бы утром", () => {
    expect(reminderStillDue(0, 0, 24)).toBe(true);
    expect(reminderStillDue(8, 0, 24)).toBe(false);
  });
});
