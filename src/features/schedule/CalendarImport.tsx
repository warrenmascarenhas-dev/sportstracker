"use client";

import { useActionState, useState } from "react";
import { importCalendar, type Preview } from "./actions";

export function CalendarImport({ teamId }: { teamId: string }) {
  const [state, action, pending] = useActionState<Preview, FormData>(importCalendar.bind(null, teamId), {});
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const send = (intent: string) => {
    const data = new FormData();
    data.set("url", url);
    data.set("intent", intent);
    if (file) data.set("file", file);
    return data;
  };
  return (
    <form action={(form) => { const data = send(String(form.get("intent"))); action(data); }} className="space-y-2">
      <label className="label">Calendar (iCal) link<input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… or webcal://…" /></label>
      <label className="label">Or an .ics file<input type="file" accept=".ics" className="input" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
      <button className="btn btn-small" name="intent" value="preview" disabled={pending}>Preview</button>
      {state.error && <p className="error">{state.error}</p>}
      {state.message && <p className="notice">{state.message}</p>}
      {state.events && (
        <>
          <ul className="max-h-64 overflow-y-auto text-sm">
            {state.events.map((e) => (
              <li key={e.uid}>{e.start.slice(0, 10)} · {e.title} → {e.type.replace("_", " ")}{e.opponent && ` (${e.homeAway}, ${e.opponent})`}{e.needsReview && <span className="badge ml-1">Needs review</span>}</li>
            ))}
          </ul>
          <button className="btn btn-primary w-full" name="intent" value="import" disabled={pending}>Import {state.events.length} events</button>
        </>
      )}
    </form>
  );
}
