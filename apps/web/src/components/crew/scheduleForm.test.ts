import { describe, expect, it } from "vite-plus/test";

import { formFromRule, scheduleJsonFromForm } from "./scheduleForm";

const NOW = Date.parse("2026-12-19T12:00:00Z");

describe("schedule form", () => {
  it("reads a rule into the matching mode", () => {
    expect(formFromRule({ kind: "interval", everyMinutes: 120 }, NOW)).toMatchObject({
      mode: "interval",
      every: 2,
      unit: "hours",
    });
    expect(
      formFromRule({ kind: "daily", timeOfDay: "07:00", weekdays: [5, 1, 2, 3, 4] }, NOW),
    ).toMatchObject({ mode: "weekdays", time: "07:00" });
    expect(formFromRule({ kind: "daily", timeOfDay: "10:00", weekdays: [1] }, NOW)).toMatchObject({
      mode: "days",
      days: [1],
    });
    expect(formFromRule({ kind: "daily", timeOfDay: "11:15", weekdays: [] }, NOW)).toMatchObject({
      mode: "daily",
      time: "11:15",
    });
  });

  it("writes the schedule Scentra Code takes", () => {
    const base = formFromRule({ kind: "daily", timeOfDay: "08:30", weekdays: [] }, NOW);
    expect(scheduleJsonFromForm(base)).toEqual({
      ok: true,
      json: '{"type":"fixed_time","timeOfDay":"08:30"}',
    });
    expect(scheduleJsonFromForm({ ...base, mode: "weekdays" })).toEqual({
      ok: true,
      json: '{"type":"fixed_time","timeOfDay":"08:30","weekdays":[1,2,3,4,5]}',
    });
    expect(scheduleJsonFromForm({ ...base, mode: "days", days: [] })).toEqual({
      ok: false,
      reason: "days",
    });
    expect(scheduleJsonFromForm({ ...base, mode: "interval", every: 45, unit: "minutes" })).toEqual(
      { ok: true, json: '{"type":"interval","everyMs":2700000}' },
    );
    expect(scheduleJsonFromForm({ ...base, time: "8:30" })).toEqual({ ok: false, reason: "time" });
  });
});
