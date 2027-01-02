// Sends email through Resend. Without RESEND_API_KEY nothing is sent, and the screens show links to copy instead.
const FROM = "SportNexIQ <invites@sportnexiq.com>";

export interface Message { to: string; subject: string; text: string; html: string }

export const mailReady = () => !!process.env.RESEND_API_KEY;

/** Where links in emails point. Never taken from the request, so a visitor can't change it. */
export const siteUrl = () =>
  (process.env.APP_URL || (process.env.VERCEL ? "https://www.sportnexiq.com" : "http://localhost:3000")).replace(/\/+$/, "");

/** Sends up to 100 messages. Says for each one, in order, whether Resend accepted it. */
export async function sendMail(messages: Message[]): Promise<boolean[]> {
  if (!messages.length) return [];
  let status = 0, reason = "";
  try {
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "User-Agent": "sportnexiq/1.0" },
      body: JSON.stringify(messages.map((m) => ({ ...m, from: FROM, to: [m.to] }))),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return messages.map(() => true);
    status = res.status;
    reason = String(((await res.json().catch(() => null)) as { name?: string } | null)?.name ?? "");
  } catch (e) {
    reason = (e as Error).name;
  }
  // One address Resend won't take refuses the whole batch, so halve it until only that one is left out.
  if ((status === 400 || status === 422) && messages.length > 1) {
    const half = Math.ceil(messages.length / 2);
    return [...(await sendMail(messages.slice(0, half))), ...(await sendMail(messages.slice(half)))];
  }
  // Only the kind of failure: addresses and links must stay out of the logs.
  console.error(`Email not sent (${messages.length}): ${status} ${reason}`);
  return messages.map(() => false);
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
