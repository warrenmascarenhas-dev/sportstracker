"use client";

import { useState, useTransition } from "react";
import { saveAll, type SettingsChange } from "./actions";

/** True if anything in the form differs from what's saved. */
const changed = (form: HTMLFormElement) => [...form.elements].some((el) => {
  if (el instanceof HTMLSelectElement) return el.selectedIndex !== Math.max(0, [...el.options].findIndex((o) => o.defaultSelected));
  if (!(el instanceof HTMLInputElement) || el.type === "hidden") return false;
  return el.type === "checkbox" || el.type === "radio" ? el.checked !== el.defaultChecked : el.value !== el.defaultValue;
});

/** Saves every edited section of team settings at once. Sections are the forms marked with data-save. */
export function SaveAll({ teamId }: { teamId: string }) {
  const [result, setResult] = useState<{ error?: boolean; text: string } | null>(null);
  const [saving, start] = useTransition();

  function save() {
    const forms = [...document.querySelectorAll<HTMLFormElement>("form[data-save]")].filter(changed);
    if (!forms.length) return setResult({ text: "There are no changes to save." });
    const changes = forms.map((f) => ({
      kind: f.dataset.save, id: f.dataset.id,
      entries: [...new FormData(f)].filter(([name, value]) => !name.startsWith("$") && typeof value === "string"),
    })) as SettingsChange[];
    setResult(null);
    start(async () => {
      const done = await saveAll(teamId, changes).catch(() => ({ error: "Your changes couldn't be saved. Check your connection and try again." }));
      if (done.error) return setResult({ error: true, text: done.error });
      // The "add a player" and "remove links" boxes are one-off instructions, so clear them.
      for (const f of forms) if (f.isConnected && f.dataset.save === "member") {
        f.querySelector<HTMLSelectElement>("select[name=player_id]")!.selectedIndex = 0;
        const unlink = f.querySelector<HTMLInputElement>("input[name=unlink]");
        if (unlink) unlink.checked = false;
      }
      setResult({ text: "All changes saved." });
    });
  }

  return (
    <div className="space-y-2">
      {result && <p className={result.error ? "error" : "notice"} role="status">{result.text}</p>}
      <button type="button" className="btn btn-primary w-full" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save all changes"}</button>
      <p className="muted">Saves edits to members, the stats members can see, and the team name and time zone. Approving, removing, inviting, adding a season and the schedule link have their own buttons.</p>
    </div>
  );
}
