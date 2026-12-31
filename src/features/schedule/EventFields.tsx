export const TYPE_LABELS: Record<string, string> = {
  game: "Game", practice: "Practice", team_event: "Team Event", gym: "Team Gym Session", other: "Other",
};

export function EventFields({ event }: {
  event?: { type: string; title: string; date: string; start: string; end: string; location: string; notes: string; opponent?: string; home_away?: string };
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="label">Type
        <select name="type" className="input" defaultValue={event?.type ?? "practice"}>
          {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label className="label">Date<input type="date" name="date" className="input" defaultValue={event?.date} required /></label>
      <label className="label">Start time<input type="time" name="start" className="input" defaultValue={event?.start} required /></label>
      <label className="label">End time<input type="time" name="end" className="input" defaultValue={event?.end} required /></label>
      <label className="label col-span-2">Title (optional)<input name="title" className="input" defaultValue={event?.title} /></label>
      <label className="label">Opponent (games)<input name="opponent" className="input" defaultValue={event?.opponent} /></label>
      <label className="label">Home or away (games)
        <select name="home_away" className="input" defaultValue={event?.home_away ?? "home"}><option value="home">Home</option><option value="away">Away</option></select>
      </label>
      <label className="label col-span-2">Location<input name="location" className="input" defaultValue={event?.location} /></label>
      <label className="label col-span-2">Notes (no medical details)<textarea name="notes" className="input" defaultValue={event?.notes} /></label>
    </div>
  );
}
