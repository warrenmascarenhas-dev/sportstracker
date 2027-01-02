"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const KEPT = ["roster", "calendar", "games"];

/** The team's name, opening a list of the person's other teams. Switching stays on Roster, Calendar or Games. */
export function TeamSwitcher({ current, teams, allTeams }: { current: string; teams: { id: string; name: string }[]; allTeams: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const section = usePathname().split("/")[3];
  const end = KEPT.includes(section) ? `/${section}` : "";
  const words = (teams.find((t) => t.id === current)?.name ?? "").split(" ");
  const last = words.pop();
  const close = () => { if (menu.current) menu.current.open = false; };

  useEffect(() => {
    const outside = (e: Event) => { if (!menu.current?.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !menu.current?.open) return;
      close();
      menu.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const item = "flex min-h-12 items-center gap-2 px-4 py-2 hover:bg-tint";
  return (
    <details ref={menu} className="group relative min-w-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center text-xl font-bold tracking-tight [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {words.join(" ")}{" "}
          {/* The arrow wraps together with the last word, so it never ends up alone. */}
          <span className="inline-block max-w-full">
            {last}<span className="sr-only">, switch team</span>
            <svg viewBox="0 0 24 24" className="ml-1 inline size-5 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </span>
        </span>
      </summary>
      <div className="absolute top-full left-0 z-30 mt-1 max-h-[50dvh] w-max min-w-full max-w-[min(20rem,calc(100vw-6rem))] overflow-y-auto rounded-lg border border-field bg-card shadow-xl">
        <ul>
          {teams.map((t) => (
            <li key={t.id}>
              <Link href={`/t/${t.id}${end}`} onClick={close} aria-current={t.id === current ? "true" : undefined}
                className={`${item} ${t.id === current ? "font-bold" : ""}`}>
                <span className="w-4 shrink-0 text-lilac" aria-hidden="true">{t.id === current && "✓"}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{t.name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href={allTeams} onClick={close} className={`${item} border-t border-line text-sm text-soft`}>All teams</Link>
      </div>
    </details>
  );
}
