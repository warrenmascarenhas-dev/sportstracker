export function PlayerFields({ player }: { player?: { first_name: string; last_name: string; jersey_number: number | null; position: string; shoots: string | null } }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="label">First name<input className="input" name="first_name" defaultValue={player?.first_name} required /></label>
      <label className="label">Last name<input className="input" name="last_name" defaultValue={player?.last_name} required /></label>
      <label className="label">Number<input className="input" name="jersey_number" type="number" min={0} max={99} defaultValue={player?.jersey_number ?? ""} /></label>
      <label className="label">Position
        <select className="input" name="position" defaultValue={player?.position ?? "C"}>{["C", "LW", "RW", "D", "G"].map((p) => <option key={p}>{p}</option>)}</select>
      </label>
      <label className="label">Shoots / catches
        <select className="input" name="shoots" defaultValue={player?.shoots ?? ""}><option value="">–</option><option value="L">Left</option><option value="R">Right</option></select>
      </label>
    </div>
  );
}
