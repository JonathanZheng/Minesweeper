import { expect, it } from "vitest";
import { dailyRun } from "../../src/game/daily";

it("shares a seed across time zones and changes at UTC midnight", () => {
  const leapDay = { dailyDate: "2024-02-29", seed: 20240229 };
  expect(dailyRun(new Date("2024-02-28T16:00:00-08:00"))).toEqual(leapDay);
  expect(dailyRun(new Date("2024-03-01T07:59:59+08:00"))).toEqual(leapDay);
  expect(dailyRun(new Date("2024-03-01T08:00:00+08:00")).seed).toBe(20240301);
});
