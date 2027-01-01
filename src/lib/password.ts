// Hashing passwords and refusing weak ones. No database or screen code here.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 128;

const N = 32768, R = 8, P = 3, BYTES = 32;

const derive = (password: string, salt: Buffer, n = N, r = R, p = P) =>
  new Promise<Buffer>((resolve, reject) =>
    // NFC, so an accented letter typed on another device still matches. Node's own memory limit is too low.
    scrypt(password.normalize("NFC"), salt, BYTES, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/** Does the same work when there's no password to compare with, so the time taken doesn't show who has an account. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [kind, n, r, p, salt, key] = (stored ?? "").split("$");
  if (kind !== "scrypt" || !key || password.length > MAX_PASSWORD) {
    await derive("", randomBytes(16));
    return false;
  }
  const expected = Buffer.from(key, "base64url");
  const given = await derive(password, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** True if the hash was made with older settings and should be replaced. */
export const isOutdated = (stored: string) => !stored.startsWith(`scrypt$${N}$${R}$${P}$`);

// The words behind most common passwords of 12 or more characters. Adding numbers or symbols to them doesn't help.
const COMMON = [
  "sportnexiq", "password", "passwort", "passw", "qwertyuiop", "qwertyui", "qwerty", "qwertz", "azerty", "asdfghjkl", "asdfgh", "asdf",
  "zxcvbnm", "zxcvbn", "qazwsxedc", "qazwsx", "iloveyou", "letmein", "welcome", "administrator", "admin", "changeme", "secret", "default",
  "football", "baseball", "basketball", "soccer", "hockey", "superman", "batman", "pokemon", "starwars", "princess", "sunshine", "monkey",
  "dragon", "master", "shadow", "michael", "jordan", "liverpool", "chelsea", "computer", "internet", "whatever", "trustno", "access",
  "login", "user", "test", "guest", "abc", "xyz", "love", "team", "coach", "owner", "player", "the", "my", "is", "me",
];
const LOOKALIKES: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

/** Nothing much is left after taking out well-known words, numbers and symbols. */
function onlyCommonWords(password: string, about: string[]) {
  const words = [...about, ...COMMON].map((w) => w.toLowerCase().replace(/[^\p{L}]/gu, "")).filter((w) => w.length > 1).sort((a, b) => b.length - a.length);
  const plain = password.toLowerCase();
  return [plain, plain.replace(/[013457@$!]/g, (c) => LOOKALIKES[c])].some((text) => {
    const letters = text.replace(/[^\p{L}]/gu, "");
    const left = words.reduce((rest, w) => rest.replaceAll(w, ""), letters);
    return left.length < letters.length && left.length < 4;
  });
}

function isPattern(password: string) {
  const c = [...password.toLowerCase()];
  for (let size = 1; size <= 4; size++) if (c.every((x, i) => x === c[i % size])) return true;
  // 123456789012, abcdefghijkl, 987654321098
  const steps = c.slice(1).filter((x, i) => [0, 1, 9].includes(Math.abs(x.codePointAt(0)! - c[i].codePointAt(0)!)));
  return steps.length >= (c.length - 1) * 0.8;
}

/** Why a new password can't be used, or "" if it can. `about` is the person's own name and email. */
export function passwordProblem(password: string, about: string[] = []): string {
  if ([...password].length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > MAX_PASSWORD) return `Use ${MAX_PASSWORD} characters or fewer.`;
  const own = about.flatMap((a) => [a, ...a.split(/[^\p{L}]+/u)]);
  return isPattern(password) || onlyCommonWords(password, own) ? "That password is too easy to guess. Choose another." : "";
}
