"use client";

import Link from "next/link";
import { useState } from "react";
import type { SheetTeam } from "./actions";

/** What was added, who was emailed, and links to send by hand for anyone who wasn't. The links are shown only here. */
export function SheetInvites({ team }: { team: SheetTeam }) {
  const [copied, setCopied] = useState("");
  const local = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const sent = team.invites.filter((i) => i.sent), left = team.invites.filter((i) => !i.sent);
  return (
    <div className="space-y-4">
      <div className="notice space-y-1" role="status">
        <p><b>{team.name}</b> was created with {team.saved} player{team.saved === 1 ? "" : "s"}.</p>
        {team.errors.map((e) => <p key={e}>{e}</p>)}
      </div>
      {sent.length > 0 && (
        <section className="card space-y-2">
          <h2>Invites emailed</h2>
          {sent.map((i) => <p key={i.email} className="break-all">{i.email} <span className="muted capitalize">{i.roles.join(", ")} · {i.players.join(", ")}</span></p>)}
          <p className="muted">See who has joined, or send one again, in the team's settings.</p>
        </section>
      )}
      {left.length > 0 && (
        <section className="card space-y-3">
          <h2>Send these links yourself</h2>
          <p className="muted">Select <b>Email</b> to open a ready-written message in your mail app, or copy the link. Each link works once, for that address, for 14 days. They're only shown now.</p>
          {local && <p className="error">These links only work on this computer until the app is online.</p>}
          {left.map((i) => {
            const link = `${window.location.origin}/join/${i.token}`;
            const subject = `Join ${team.name} on SportNexIQ`;
            const body = `You're invited to follow ${team.name}.\n\nOpen this link and sign in with ${i.email}:\n${link}\n\nThe link works once and expires in 14 days.`;
            return (
              <div key={i.token} className="space-y-2 border-t border-line pt-3">
                <p className="break-all font-medium">{i.email}</p>
                <p className="muted capitalize">{i.roles.join(", ")} · {i.players.join(", ")}</p>
                <div className="flex gap-2">
                  <a className="btn btn-small flex-1" aria-label={`Email ${i.email}`}
                    href={`mailto:${encodeURIComponent(i.email).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>Email</a>
                  <button type="button" className="btn btn-small flex-1" aria-label={`Copy the link for ${i.email}`}
                    onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(i.token), () => prompt("Copy this link", link))}>
                    {copied === i.token ? "Copied" : "Copy link"}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}
      <Link href={`/t/${team.id}`} className="btn btn-primary w-full">Go to team</Link>
    </div>
  );
}
