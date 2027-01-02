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

export const OwnStatsNote = ({ linked }: { linked: boolean }) => (
  <p className="notice">Your team shows stats for your own player only.{!linked && " Your account isn't linked to a player yet, so ask an Owner or Admin to link it."}</p>
);

/** The full logo, for dark backgrounds. */
export const BrandLogo = ({ className }: { className: string }) => <img src="/brand/sportnexiq-logo.svg" alt="SportNexIQ" width={641} height={96} className={`w-auto ${className}`} />;

/** A page outside a team. Without a title, the logo is the heading. `nav` is a team's menu. */
export function Shell({ title, userName, nav, children }: { title?: string; userName?: string; nav?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header className="topbar">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-6">
          {title ? (
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/" className="shrink-0"><img src="/brand/sportnexiq-mark.svg" alt="SportNexIQ home" width={36} height={36} /></Link>
              <h1>{title}</h1>
            </div>
          ) : <h1><BrandLogo className="h-10 sm:h-12" /></h1>}
          {userName && <Link className="link text-sm" href="/settings">{userName}</Link>}
        </div>
        {nav && <div className="mx-auto max-w-2xl wide:px-4">{nav}</div>}
      </header>
      <main className={`mx-auto max-w-2xl space-y-4 px-4 pt-6 ${nav ? "pb-28 wide:pb-6" : "pb-6"}`}>{children}</main>
    </>
  );
}
