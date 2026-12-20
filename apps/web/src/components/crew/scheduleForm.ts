import type { ScheduleRule } from "./crewActivityModel";

export type ScheduleMode = "daily" | "weekdays" | "days" | "interval" | "once";
export type IntervalUnit = "minutes" | "hours";

export interface ScheduleForm {
  readonly mode: ScheduleMode;
  /** "HH:MM", for daily, weekday and chosen-day schedules. */
  readonly time: string;
  /** 0 Sunday to 6 Saturday, for chosen-day schedules. */
  readonly days: ReadonlyArray<number>;
  readonly every: number;
  readonly unit: IntervalUnit;
  /** A local `datetime-local` value, for one-time runs. */
  readonly onceAt: string;
}

const WEEKDAYS = [1, 2, 3, 4, 5];

const pad = (value: number) => String(value).padStart(2, "0");

/** A `datetime-local` value for a moment, in this machine's time zone. */
export function localDateTimeValue(at: Date): string {
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

export function formFromRule(rule: ScheduleRule, now: number): ScheduleForm {
  const base: ScheduleForm = {
    mode: "daily",
    time: "09:00",
    days: [1],
    every: 30,
    unit: "minutes",
    onceAt: localDateTimeValue(new Date(now + 60 * 60_000)),
  };
  if (rule.kind === "interval") {
    return rule.everyMinutes % 60 === 0
      ? { ...base, mode: "interval", every: rule.everyMinutes / 60, unit: "hours" }
      : { ...base, mode: "interval", every: rule.everyMinutes, unit: "minutes" };
  }
  if (rule.kind === "daily") {
    const days = [...rule.weekdays].toSorted((a, b) => a - b);
    const mode: ScheduleMode =
      days.length === 0 || days.length === 7
        ? "daily"
        : days.length === 5 && WEEKDAYS.every((day) => days.includes(day))
          ? "weekdays"
          : "days";
    return { ...base, mode, time: rule.timeOfDay, days: mode === "days" ? days : base.days };
  }
  if (rule.kind === "once" && rule.runAt !== null) {
    return { ...base, mode: "once", onceAt: localDateTimeValue(new Date(rule.runAt)) };
  }
  return base;
}

/** The schedule object Scentra Code takes, as JSON, or why the form can't be saved. */
export function scheduleJsonFromForm(
  form: ScheduleForm,
):
  | { readonly ok: true; readonly json: string }
  | { readonly ok: false; readonly reason: "time" | "days" | "every" | "once" } {
  if (form.mode === "interval") {
    const minutes = form.unit === "hours" ? form.every * 60 : form.every;
    if (!Number.isFinite(minutes) || minutes < 1) return { ok: false, reason: "every" };
    return {
      ok: true,
      json: JSON.stringify({ type: "interval", everyMs: Math.round(minutes * 60_000) }),
    };
  }
  if (form.mode === "once") {
    const at = new Date(form.onceAt);
    if (Number.isNaN(at.getTime())) return { ok: false, reason: "once" };
    return { ok: true, json: JSON.stringify({ type: "once", runAt: at.toISOString() }) };
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.time)) return { ok: false, reason: "time" };
  if (form.mode === "days" && form.days.length === 0) return { ok: false, reason: "days" };
  const weekdays =
    form.mode === "weekdays"
      ? WEEKDAYS
      : form.mode === "days"
        ? [...form.days].toSorted((a, b) => a - b)
        : [];
  return {
    ok: true,
    json: JSON.stringify({
      type: "fixed_time",
      timeOfDay: form.time,
      ...(weekdays.length > 0 && weekdays.length < 7 ? { weekdays } : {}),
    }),
  };
}
