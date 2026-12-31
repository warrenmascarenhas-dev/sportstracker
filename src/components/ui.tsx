import Link from "next/link";

export type Search = Promise<Record<string, string | undefined>>;

export function Flash({ error, message }: { error?: string; message?: string }) {
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="notice" role="status">{message}</p>}
    </>
  );
}

export function Shell({ title, userName, children }: { title: string; userName?: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <header className="flex items-center justify-between gap-2">
        <h1>{title}</h1>
        {userName && <Link className="link text-sm" href="/settings">{userName}</Link>}
      </header>
      {children}
    </main>
  );
}
