const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "in 2 hr", "12 min ago", "now": short and either side of now. */
export function relativeTime(iso: string, now: number, locale: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  const diff = at - now;
  const abs = Math.abs(diff);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (abs < MINUTE) return format.format(0, "minute");
  if (abs < HOUR) return format.format(Math.round(diff / MINUTE), "minute");
  if (abs < DAY) return format.format(Math.round(diff / HOUR), "hour");
  return format.format(Math.round(diff / DAY), "day");
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** A wall-clock time, with the weekday when it is not today: "11:15 AM", "Mon 10:00 AM". */
export function clockLabel(iso: string, now: number, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(at);
  if (sameDay(at, new Date(now))) return time;
  if (Math.abs(at.getTime() - now) < 6 * DAY) {
    const day = new Intl.DateTimeFormat(locale, { weekday: "short" }).format(at);
    return `${day} ${time}`;
  }
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
}

/** "11:15" in the locale's clock: "11:15 AM". */
export function timeOfDayLabel(timeOfDay: string, locale: string): string {
  const [hours, minutes] = timeOfDay.split(":").map(Number);
  if (
    hours === undefined ||
    minutes === undefined ||
    Number.isNaN(hours) ||
    Number.isNaN(minutes)
  ) {
    return timeOfDay;
  }
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(
    new Date(2026, 0, 1, hours, minutes),
  );
}

/** Short weekday names for 0 (Sunday) to 6, joined: "Mon, Thu". */
export function weekdaysLabel(days: ReadonlyArray<number>, locale: string): string {
  const format = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  // 2026-01-04 is a Sunday.
  return days.map((day) => format.format(Date.UTC(2026, 0, 4 + day))).join(", ");
}

/** How long a run took: "48s", "7m", "1h 5m". */
export function durationLabel(startIso: string, endIso: string | null, now: number): string {
  const start = Date.parse(startIso);
  const end = endIso === null ? now : Date.parse(endIso);
  if (Number.isNaN(start) || Number.isNaN(end)) return "";
  const seconds = Math.max(0, Math.round((end - start) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const EASTERN = "America/New_York";

/** A time on the user's clock, Eastern: "11:00 AM ET", "Sat 11:00 AM ET", "Jan 2, 10:00 AM ET". */
export function easternLabel(iso: string, now: number, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const dayKey = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: EASTERN }).format(date);
  const time = new Intl.DateTimeFormat(locale, {
    timeZone: EASTERN,
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
  if (dayKey(at) === dayKey(new Date(now))) return `${time} ET`;
  if (Math.abs(at.getTime() - now) < 6 * DAY) {
    const day = new Intl.DateTimeFormat(locale, { timeZone: EASTERN, weekday: "short" }).format(at);
    return `${day} ${time} ET`;
  }
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: EASTERN,
    month: "short",
    day: "numeric",
  }).format(at);
  return `${date}, ${time} ET`;
}

/** The clock time alone, Eastern: "8:51 AM". */
export function easternTime(iso: string, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    timeZone: EASTERN,
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
}

/** "Today", "Yesterday" or "Tomorrow" in the locale, capitalised. */
function relativeDay(offset: number, locale: string): string {
  const word = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(offset, "day");
  return word.charAt(0).toLocaleUpperCase(locale) + word.slice(1);
}

/** A chat's time stamp: "11:15 AM" today, "Yesterday", "Sat" this week, else "Dec 12". */
export function chatTime(iso: string, now: number, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const today = new Date(now);
  if (sameDay(at, today)) {
    return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(at);
  }
  if (sameDay(at, new Date(now - DAY))) return relativeDay(-1, locale);
  if (Math.abs(now - at.getTime()) < 6 * DAY) {
    return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(at);
  }
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(at);
}

/** A day divider in a chat: "Today", "Yesterday", "Thu, Dec 17". */
export function chatDay(iso: string, now: number, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  for (const offset of [0, -1, 1]) {
    if (sameDay(at, new Date(now + offset * DAY))) return relativeDay(offset, locale);
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(at);
}

/** The local calendar day of a time, for grouping a chat by day. */
export function dayKey(iso: string): string {
  const at = new Date(iso);
  return `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`;
}

/** The clock time alone, in the viewer's zone: "11:53 PM". */
export function timeOnly(iso: string, locale: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(at);
}
