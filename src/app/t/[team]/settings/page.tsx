import { Flash, type Search } from "@/components/ui";
import { addOwner, addSeason, archiveTeam, createInvites, newJoinCode, removeLogo, resendInvite, revokeInvite, saveMember, saveTeam, saveVisibility } from "@/features/teams/actions";
import { calendarRefresh, removeCalendar } from "@/features/schedule/actions";
import { CalendarImport } from "@/features/schedule/CalendarImport";
import { SaveAll } from "@/features/teams/SaveAll";
import { LogoUpload } from "@/features/teams/TeamLogo";
import { requireTeam } from "@/lib/context";
import { one, q } from "@/lib/db";
import { mailReady } from "@/lib/mail";
import { can, STATS } from "@/lib/permissions";
import { fmtDate, fmtDateTime } from "@/lib/time";

const GRANTABLE = ["admin", "coach", "contributor", "parent", "player"];

export default async function Settings({ params, searchParams }: { params: Promise<{ team: string }>; searchParams: Search }) {
  const { team } = await params;
  const { error, message, invites } = await searchParams;
  const ctx = await requireTeam(team, "team.manage");
  const tz = ctx.team.time_zone;
  const members = await q<{ id: string; name: string; email: string; roles: string[]; status: string; note: string | null; players: string | null }>(
    `select m.id, u.display_name as name, u.email, m.roles, m.status, m.request_note as note,
       (select string_agg(p.first_name || ' ' || p.last_name, ', ') from membership_player mp join player p on p.id = mp.player_id where mp.membership_id = m.id) as players
     from membership m join users u on u.id = m.user_id where m.team_id = $1 and m.status <> 'removed' order by m.status desc, u.display_name`, [team]);
  const players = await q<{ id: string; name: string }>("select id, first_name || ' ' || last_name as name from player where team_id = $1 order by last_name", [team]);
  const pendingInvites = await q<{ id: string; email: string; used_at: Date | null; revoked_at: Date | null; expires_at: Date; emailed_at: Date | null }>(
    "select * from invite where team_id = $1 and revoked_at is null order by expires_at desc limit 50", [team]);
  const vis = new Map((await q<{ stat_key: string; visible: boolean }>("select * from stat_visibility where team_id = $1", [team])).map((v) => [v.stat_key, v.visible]));
  const calendar = await one<{ url: string; last_success_at: Date | null; last_error: string | null }>("select * from calendar_source where team_id = $1", [team]);
  const roleBoxes = (selected: string[]) => (
    <div className="flex flex-wrap gap-3">
      {GRANTABLE.map((r) => <label key={r} className="flex items-center gap-1 text-sm capitalize"><input type="checkbox" name="role" value={r} defaultChecked={selected.includes(r)} />{r}</label>)}
    </div>
  );
  return (
    <>
      <h1>Team settings</h1>
      <Flash error={error} message={message} />

      <section className="card space-y-3">
        <h2>Members</h2>
        {members.map((m) => (
          <details key={m.id} open={m.status === "pending"} className="border-t border-line pt-2">
            <summary className="cursor-pointer">
              {m.name} <span className="muted">{m.roles.join(", ")}{m.players && ` · ${m.players}`}</span>
              {m.status === "pending" && <span className="badge ml-2">Waiting for approval</span>}
            </summary>
            <form action={saveMember.bind(null, team, m.id)} className="space-y-2 py-2" key={`${m.roles.join()}|${m.players}`}
              data-save={m.status === "active" ? "member" : undefined} data-id={m.id}>
              <p className="muted">{m.email}{m.note && ` · says: ${m.note}`}</p>
              {roleBoxes(m.roles)}
              <label className="label">Link to a player (parent or player)
                <select name="player_id" className="input"><option value="">No change</option>{players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </label>
              {m.players && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="unlink" />Remove current player links first</label>}
              <div className="flex gap-2">
                <button className="btn btn-small btn-primary" name="intent" value="save">{m.status === "pending" ? "Approve" : "Save"}</button>
                <button className="btn btn-small" name="intent" value="remove">Remove</button>
              </div>
            </form>
          </details>
        ))}
        {can(ctx.roles, "member.makeOwner") && (
          <form action={addOwner.bind(null, team)} className="flex items-end gap-2">
            <label className="label flex-1">Make a member an Owner (email)<input name="email" type="email" className="input" required /></label>
            <button className="btn btn-small">Make Owner</button>
          </form>
        )}
      </section>

      <section className="card space-y-3">
        <h2>Invite people</h2>
        {invites && (
          <div className="notice space-y-1">
            <p>{mailReady() ? "These weren't emailed." : "Email isn't connected."} Copy each link and send it yourself. They're shown once.</p>
            {invites.split(",").map((i) => { const [email, token] = i.split("|"); return <p key={token} className="break-all">{email}: <a className="link" href={`/join/${token}`}>/join/{token}</a></p>; })}
          </div>
        )}
        <form action={createInvites.bind(null, team)} className="space-y-2">
          <label className="label">Email addresses<textarea name="emails" className="input" /></label>
          <label className="label">Or upload a CSV<input type="file" name="file" accept=".csv,.txt" className="input" /></label>
          {roleBoxes(["parent"])}
          <button className="btn btn-primary w-full">{mailReady() ? "Email invites" : "Create invite links"}</button>
        </form>
        {pendingInvites.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere]">{i.email} · {i.used_at ? "accepted" : i.expires_at < new Date() ? "expired" : i.emailed_at ? `emailed ${fmtDate(i.emailed_at, tz)}` : "not emailed"}</span>
            {!i.used_at && (
              <div className="flex shrink-0 gap-2">
                <form action={resendInvite.bind(null, team, i.id)}><button className="btn btn-small" aria-label={`${mailReady() ? "Send again" : "New link"} for ${i.email}`}>{mailReady() ? "Send again" : "New link"}</button></form>
                <form action={revokeInvite.bind(null, team, i.id)}><button className="btn btn-small" aria-label={`Cancel the invite for ${i.email}`}>Cancel</button></form>
              </div>
            )}
          </div>
        ))}
        <p>Invite code: {ctx.team.join_code ? <a className="link" href={`/join/${ctx.team.join_code}`}>/join/{ctx.team.join_code}</a> : "switched off"}</p>
        <div className="flex gap-2">
          <form action={newJoinCode.bind(null, team, true)}><button className="btn btn-small">New code</button></form>
          <form action={newJoinCode.bind(null, team, false)}><button className="btn btn-small">Switch off</button></form>
        </div>
        <p className="muted">People who use the code see nothing until you approve them.</p>
      </section>

      <section id="stats" className="card">
        <h2>Stats members can see</h2>
        <p className="muted">For Contributors, Parents and Players. Staff always see everything.</p>
        <form action={saveVisibility.bind(null, team)} className="space-y-1" data-save="visibility"
          key={`${ctx.team.own_stats_only}|${STATS.map((s) => Number(vis.get(s.key) ?? s.on)).join("")}`}>
          <fieldset className="space-y-1 pb-3">
            <legend className="py-1 font-medium">Parents and players see stats for</legend>
            {([["team", "The whole team", !ctx.team.own_stats_only], ["own", "Only their own player", ctx.team.own_stats_only]] as const).map(([value, label, on]) => (
              <label key={value} className="flex items-center gap-2"><input type="radio" name="scope" value={value} defaultChecked={on} />{label}</label>
            ))}
          </fieldset>
          <p className="font-medium">Which stats</p>
          {STATS.map((s) => <label key={s.key} className="flex items-center gap-2"><input type="checkbox" name={s.key} defaultChecked={vis.get(s.key) ?? s.on} />{s.label}</label>)}
          <button className="btn btn-primary mt-2 w-full">Save</button>
        </form>
      </section>

      <section className="card space-y-3">
        <h2>Schedule link</h2>
        {calendar && (
          <>
            <p className="break-all">{calendar.url}</p>
            <p className="muted">Last update: {calendar.last_success_at ? fmtDateTime(calendar.last_success_at, tz) : "never"}. Checked every hour while the app runs.</p>
            {calendar.last_error && <p className="error">{calendar.last_error}</p>}
            <div className="flex gap-2">
              <form action={calendarRefresh.bind(null, team)}><button className="btn btn-small">Refresh now</button></form>
              <form action={removeCalendar.bind(null, team)}><button className="btn btn-small">Remove link</button></form>
            </div>
          </>
        )}
        <CalendarImport teamId={team} />
      </section>

      <section className="card space-y-3">
        <h2>Team</h2>
        <div className="flex items-center gap-3">
          <LogoUpload teamId={team} version={ctx.team.logo} />
          <div className="flex-1"><p className="text-sm font-medium">Team logo</p><p className="muted">{ctx.team.logo ? "Select the logo to change it." : "Select the square to add one."} PNG, JPG or WebP.</p></div>
          {ctx.team.logo && <form action={removeLogo.bind(null, team)}><button className="btn btn-small">Remove logo</button></form>}
        </div>
        <form action={saveTeam.bind(null, team)} className="space-y-2" data-save="team" key={`${ctx.team.name}|${tz}`}>
          <label className="label">Name<input name="name" className="input" defaultValue={ctx.team.name} /></label>
          <label className="label">Time zone<select name="time_zone" className="input" defaultValue={tz}>{Intl.supportedValuesOf("timeZone").map((z) => <option key={z}>{z}</option>)}</select></label>
          <button className="btn btn-small">Save</button>
        </form>
        <form action={addSeason.bind(null, team)} className="space-y-2 border-t border-line pt-3">
          <p>Current season: {ctx.season.name} ({ctx.season.starts_on} to {ctx.season.ends_on})</p>
          <label className="label">New season name<input name="season" className="input" /></label>
          <label className="label">Starts<input type="date" name="starts_on" className="input" /></label>
          <label className="label">Ends<input type="date" name="ends_on" className="input" /></label>
          <label className="flex items-center gap-2"><input type="checkbox" name="copy" defaultChecked />Copy the current roster</label>
          <button className="btn btn-small">Add season</button>
        </form>
        {can(ctx.roles, "team.archive") && (
          <details><summary className="cursor-pointer text-sm">Archive team</summary>
            <form action={archiveTeam.bind(null, team)}><button className="btn btn-small">Yes, archive this team</button></form>
          </details>
        )}
      </section>

      <SaveAll teamId={team} />
    </>
  );
}
