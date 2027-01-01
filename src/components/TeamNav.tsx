"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS: Record<string, string> = {
  Home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  Roster: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.3M18 14.5c2.1.8 3.5 2.8 3.5 5.5",
  Calendar: "M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM4 10.5h16M8 3.5V8M16 3.5V8",
  Games: "M4 9c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9",
  Settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
};

/** Shortcut to the live game, hidden while you're already in it. */
export function LiveLink({ href, opponent }: { href: string; opponent: string }) {
  if (usePathname().startsWith(href)) return null;
  return <Link href={href} className="btn btn-primary mb-4 w-full"><span className="live-dot" aria-hidden="true" />Live now: vs {opponent}</Link>;
}

/** A bar at the bottom on phones, tabs in the header on larger screens. */
export function TeamNav({ base, items }: { base: string; items: [label: string, href: string][] }) {
  const path = usePathname();
  const section = (href: string) => path === href || (href !== base && path.startsWith(`${href}/`));
  const isActive = (label: string, href: string) =>
    section(href) ||
    (label === "Roster" && /\/(players|lines)(\/|$)/.test(path)) ||
    (label === "Calendar" && path.startsWith(`${base}/events/`)) ||
    (label === "Games" && path === `${base}/prep`);
  return (
    <nav aria-label="Team" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:static sm:gap-1 sm:border-0 sm:bg-transparent sm:pb-0">
      {items.map(([label, href]) => {
        const active = isActive(label, href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors sm:h-11 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-t-md sm:px-4 sm:text-sm ${
              active ? "text-white shadow-[inset_0_4px_0_var(--brand)] sm:bg-brand sm:shadow-none" : "text-soft hover:text-white"}`}>
            <svg viewBox="0 0 24 24" className="size-6 sm:size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[label]} /></svg>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
