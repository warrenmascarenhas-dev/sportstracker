import Link from "next/link";
import type { Result } from "@/sports/hockey/stats";

export type Search = Promise<Record<string, string | undefined>>;

export function Flash({ error, message }: { error?: string; message?: string }) {
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </>
  );
}

const RESULTS: Record<Result, string> = { W: "Win", L: "Loss", T: "Tie", OTL: "Overtime loss" };

export function ResultBadge({ result }: { result: Result }) {
  return <span className={`result result-${result}`} title={RESULTS[result]} aria-label={RESULTS[result]}>{result}</span>;
}

export function Shell({ title, userName, children }: { title: string; userName?: string; children: React.ReactNode }) {
  return (
    <>
      <header className="topbar">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-6">
          <h1>{title}</h1>
          {userName && <Link className="link text-sm" href="/settings">{userName}</Link>}
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">{children}</main>
    </>
  );
}
