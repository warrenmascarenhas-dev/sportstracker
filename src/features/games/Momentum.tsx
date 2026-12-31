export function Momentum({ points }: { points: { t: number; v: number }[] }) {
  const maxT = Math.max(points.at(-1)?.t ?? 0, 60_000);
  const maxV = Math.max(2, ...points.map((p) => Math.abs(p.v)));
  const line = points.map((p) => `${((p.t / maxT) * 300).toFixed(1)},${(40 - (p.v / maxV) * 36).toFixed(1)}`).join(" ");
  const now = points.at(-1)?.v ?? 0;
  return (
    <div className="card">
      <p className="flex justify-between font-medium">
        <span>Momentum</span>
        <span className="muted">{Math.abs(now) < 0.3 ? "Even" : now > 0 ? "With us" : "With them"}</span>
      </p>
      <svg viewBox="0 0 300 80" className="w-full" role="img" aria-label={`Momentum chart. ${Math.abs(now) < 0.3 ? "Even" : now > 0 ? "With us" : "With them"}.`}>
        <line x1="0" x2="300" y1="40" y2="40" stroke="currentColor" opacity="0.3" strokeDasharray="4 4" />
        <polyline points={line} fill="none" stroke="var(--color-brand)" strokeWidth="2" />
      </svg>
      <p className="muted">Above the line: more of the recent shots are ours.</p>
    </div>
  );
}
