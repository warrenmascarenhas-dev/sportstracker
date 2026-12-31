export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { q } = await import("@/lib/db");
  const { refreshCalendar } = await import("@/features/schedule/server");
  setInterval(async () => {
    try {
      for (const { team_id } of await q<{ team_id: string }>("select team_id from calendar_source")) await refreshCalendar(team_id);
    } catch (err) {
      console.error("Calendar refresh failed", err);
    }
  }, 3_600_000).unref();
}
