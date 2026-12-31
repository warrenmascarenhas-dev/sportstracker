function parts(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  return Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
}

/** "2027-01-09" + "18:30" in the team's time zone, as a UTC Date. */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(guess), timeZone);
    const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
    guess += wanted - shown;
  }
  return new Date(guess);
}

export const dayKey = (d: Date, tz: string) => { const p = parts(d, tz); return `${p.year}-${p.month}-${p.day}`; };
export const timeKey = (d: Date, tz: string) => { const p = parts(d, tz); return `${p.hour}:${p.minute}`; };

export const fmtDate = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(d);
export const fmtTime = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d);
export const fmtDateTime = (d: Date, tz: string) => `${fmtDate(d, tz)}, ${fmtTime(d, tz)}`;

export function isTimeZone(tz: string) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}
