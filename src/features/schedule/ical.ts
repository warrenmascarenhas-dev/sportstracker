// Reading a team calendar link (iCal).
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import ICAL from "ical.js";
import { zonedToUtc } from "@/lib/time";

export interface ImportedEvent {
  uid: string; title: string; start: Date; end: Date; location: string; notes: string;
  type: "game" | "practice" | "team_event" | "gym" | "other";
  opponent: string | null; homeAway: "home" | "away"; needsReview: boolean;
}

export function classify(title: string): Pick<ImportedEvent, "type" | "opponent" | "homeAway" | "needsReview"> {
  const base = { opponent: null, homeAway: "home" as const, needsReview: false };
  const away = title.match(/(?:^|\s)@\s*(.+)$/);
  const home = title.match(/\bvs\.?\s+(.+)$/i);
  if (/\bpractice\b/i.test(title)) return { ...base, type: "practice" };
  if (/\b(gym|dryland)\b/i.test(title)) return { ...base, type: "gym" };
  if (away) return { ...base, type: "game", opponent: away[1].trim(), homeAway: "away" };
  if (home) return { ...base, type: "game", opponent: home[1].trim() };
  if (/\bgame\b/i.test(title)) return { ...base, type: "game", opponent: "Opponent to be confirmed", needsReview: true };
  if (/\b(team|party|dinner|meeting|banquet)\b/i.test(title)) return { ...base, type: "team_event" };
  return { ...base, type: "other", needsReview: true };
}

export function parseIcs(text: string, timeZone: string, now = Date.now()): ImportedEvent[] {
  const root = new ICAL.Component(ICAL.parse(text));
  root.getAllSubcomponents("vtimezone").forEach((z) => ICAL.TimezoneService.register(z));
  const from = now - 180 * 86_400_000, to = now + 365 * 86_400_000;
  const toDate = (t: ICAL.Time) =>
    // Times with no zone mean the team's own time.
    t.zone?.tzid === "floating"
      ? zonedToUtc(`${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`,
          `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`, timeZone)
      : t.toJSDate();

  const all = root.getAllSubcomponents("vevent").map((c) => new ICAL.Event(c));
  const exceptions = all.filter((e) => e.isRecurrenceException());
  const out: ImportedEvent[] = [];
  const add = (e: ICAL.Event, uid: string, s: ICAL.Time, f: ICAL.Time) => {
    const start = toDate(s);
    if (start.getTime() < from || start.getTime() > to) return;
    if (e.component.getFirstPropertyValue("status") === "CANCELLED") return;
    const title = (e.summary || "Event").slice(0, 200);
    out.push({
      uid, title, start, end: toDate(f), location: (e.location || "").slice(0, 200),
      notes: (e.description || "").slice(0, 2000), ...classify(title),
    });
  };
  for (const event of all.filter((e) => !e.isRecurrenceException())) {
    if (!event.isRecurring()) { add(event, event.uid, event.startDate, event.endDate); continue; }
    exceptions.filter((x) => x.uid === event.uid).forEach((x) => event.relateException(x));
    const it = event.iterator();
    for (let i = 0, next = it.next(); next && i < 2000 && toDate(next).getTime() <= to; i++, next = it.next()) {
      const d = event.getOccurrenceDetails(next);
      add(d.item, `${event.uid}#${next.toString()}`, d.startDate, d.endDate);
    }
  }
  return out.slice(0, 500);
}

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const)
  blocked.addSubnet(net, bits, "ipv4");
blocked.addAddress("::", "ipv6");
blocked.addAddress("::1", "ipv6");
blocked.addSubnet("fc00::", 7, "ipv6");
blocked.addSubnet("fe80::", 10, "ipv6");
blocked.addSubnet("64:ff9b::", 96, "ipv6");

export function isPublicAddress(address: string) {
  const family = isIP(address);
  return family !== 0 && !blocked.check(address, family === 4 ? "ipv4" : "ipv6");
}

/** Fetches public web addresses only, checking again after each redirect. */
export async function fetchCalendar(input: string): Promise<string> {
  let url = new URL(input.trim().replace(/^webcal:/i, "https:"));
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Use a web address starting with https://");
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) throw new Error("That address isn't allowed.");
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`The calendar site answered with error ${res.status}.`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > 2_000_000) throw new Error("That calendar is too large.");
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link isn't a calendar (iCal) feed.");
    return text;
  }
  throw new Error("Too many redirects.");
}
