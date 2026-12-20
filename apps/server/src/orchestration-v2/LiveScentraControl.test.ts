import { describe, expect, it } from "@effect/vitest";

import { checkMessageText, parseScheduleInput } from "./LiveScentraControl.ts";

describe("parseScheduleInput", () => {
  it("keeps valid schedules and drops redundant weekdays", () => {
    expect(parseScheduleInput('{"type":"interval","everyMs":1800000}')).toEqual({
      type: "interval",
      everyMs: 1_800_000,
    });
    expect(
      parseScheduleInput('{"type":"fixed_time","timeOfDay":"09:30","weekdays":[1,2,3,4,5]}'),
    ).toEqual({ type: "fixed_time", timeOfDay: "09:30", weekdays: [1, 2, 3, 4, 5] });
    expect(
      parseScheduleInput('{"type":"fixed_time","timeOfDay":"07:00","weekdays":[0,1,2,3,4,5,6]}'),
    ).toEqual({ type: "fixed_time", timeOfDay: "07:00" });
    expect(parseScheduleInput('{"type":"once","runAt":"2027-01-02T15:00:00.000Z"}')).toEqual({
      type: "once",
      runAt: "2027-01-02T15:00:00.000Z",
    });
  });

  it("explains bad input", () => {
    expect(() => parseScheduleInput('{"type":"interval","everyMs":1000}')).toThrow("one minute");
    expect(() => parseScheduleInput('{"type":"fixed_time","timeOfDay":"25:00"}')).toThrow("time");
    expect(() => parseScheduleInput('{"type":"webhook"}')).toThrow("Unknown");
  });
});

describe("checkMessageText", () => {
  it("trims a text and refuses empty or very long ones", () => {
    expect(checkMessageText("  How many shops are left?\n")).toBe("How many shops are left?");
    expect(() => checkMessageText("   ")).toThrow("Write a message");
    expect(() => checkMessageText("x".repeat(8001))).toThrow("under 8000");
  });
});
