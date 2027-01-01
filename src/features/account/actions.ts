"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { acceptInviteAs, askToJoin, findInvite, findJoinTeam, hashToken, JOIN_ROLES } from "@/features/teams/invites";
import { endSession, getUser, networkAddress, requireUser, sessionHash, startSession, testSignInAllowed } from "@/lib/auth";
import { field } from "@/lib/context";
import { inTransaction, one, q } from "@/lib/db";
import { isEmail } from "@/lib/email";
import { hashPassword, isOutdated, passwordProblem, verifyPassword } from "@/lib/password";
import { codeWorks, countTry, createAccount, linkOwner, Refused, setPassword, startClub, TOO_MANY } from "./server";

/** What a form shows after a problem. `values` refills it, and never holds a password. */
export interface FormState { error?: string; message?: string; values?: Record<string, string> }

const safeNext = (next: string) => (/^\/(?!\/)/.test(next) && !next.includes("\\") ? next : "/");
const secretField = (form: FormData, name: string) => String(form.get(name) ?? "");

/** Turns a refusal into a message for the form. Anything else is a real fault. */
const refusal = (e: unknown) => {
  if (e instanceof Refused) return e.message;
  throw e;
};

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = field(form, "email").toLowerCase().slice(0, 254), password = secretField(form, "password");
  const values = { email };
  const byAddress = await countTry("sign_in_ip", await networkAddress());
  const byEmail = byAddress && (await countTry("sign_in_email", email));
  if (!byEmail) return { error: TOO_MANY, values };
  const user = await one<{ id: string; hash: string | null }>(
    "select u.id, p.hash from users u left join user_password p on p.user_id = u.id where u.email = $1", [email]);
  if (!(await verifyPassword(password, user?.hash)) || !user) return { error: "Email or password is wrong.", values };
  await byAddress();
  await byEmail();
  if (isOutdated(user.hash!)) await q("update user_password set hash = $2 where user_id = $1", [user.id, await hashPassword(password)]);
  await startSession(user.id);
  redirect(safeNext(field(form, "next")));
}

/** Picks a sample person. The local database only. */
export async function signInAsSample(form: FormData) {
  if (!(await testSignInAllowed())) redirect("/sign-in");
  const user = await one<{ id: string }>("select id from users where email = $1", [field(form, "email")]);
  if (!user) redirect("/sign-in");
  await startSession(user.id);
  redirect(safeNext(field(form, "next")));
}

export async function signOut(form?: FormData) {
  await endSession();
  const next = form ? field(form, "next") : "";
  redirect(next ? safeNext(next) : "/sign-in");
}

/** A new owner, or someone signed in who is starting a club of their own. */
export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const code = field(form, "code").slice(0, 60), name = field(form, "name").slice(0, 80), email = field(form, "email").toLowerCase();
  const values = { code, name, email };
  const me = await getUser();
  if (me && (await one("select 1 from client_owner where user_id = $1", [me.id]))) redirect("/home");

  // The code comes first: without one, this page says nothing about who has an account.
  const undo = await countTry("signup_ip", await networkAddress());
  if (!undo) return { error: TOO_MANY, values };
  if (!(await codeWorks(code))) return { error: "That code isn't valid. Ask for a new one.", values };
  await undo();

  let userId = me?.id;
  try {
    if (me) await inTransaction((tx) => startClub(tx, code, me.id, me.display_name));
    else {
      const password = secretField(form, "password");
      const problem = !name ? "Enter your name." : !isEmail(email) ? "Enter a valid email address." : passwordProblem(password, [name, email]);
      if (problem) return { error: problem, values };
      const hash = await hashPassword(password);
      userId = await inTransaction(async (tx) => {
        const id = await createAccount(tx, email, name, hash);
        await startClub(tx, code, id, name);
        return id;
      });
    }
  } catch (e) {
    const error = refusal(e);
    return { error: error.includes("already has") ? `${error} Sign in first, then enter your code.` : error, values };
  }
  if (!me) await startSession(userId!);
  redirect("/home");
}

/** Creates an account from a personal invite or a team's join link, and joins that team. */
export async function joinWithNewAccount(code: string, _: FormState, form: FormData): Promise<FormState> {
  const path = `/join/${encodeURIComponent(code)}`;
  if (await getUser()) redirect(path);
  const invite = await findInvite(code);
  const team = invite ? undefined : await findJoinTeam(code);
  if (!invite && !team) return { error: "This invite or code is no longer valid." };

  // An invite is only for its own address, whatever the form says.
  const email = invite ? invite.email : field(form, "email").toLowerCase();
  const name = field(form, "name").slice(0, 80), role = field(form, "role"), playerName = field(form, "player_name").slice(0, 100);
  const values = { name, email, role, player_name: playerName };
  const password = secretField(form, "password");
  const problem = !name ? "Enter your name." : !isEmail(email) ? "Enter a valid email address."
    : team && !JOIN_ROLES.includes(role) ? "Choose whether you are a parent, a player or a contributor." : passwordProblem(password, [name, email]);
  if (problem) return { error: problem, values };
  if (team && !(await countTry("join_ip", await networkAddress()))) return { error: TOO_MANY, values };

  const hash = await hashPassword(password);
  let userId: string;
  try {
    userId = await inTransaction(async (tx) => {
      const id = await createAccount(tx, email, name, hash);
      if (team) await askToJoin(tx, team.id, id, role, playerName);
      else if (!(await acceptInviteAs(tx, code, { id, email }))) throw new Refused("This invite or code is no longer valid.");
      return id;
    });
  } catch (e) {
    const error = refusal(e);
    return { error: error.includes("already has") ? `${error} Sign in instead.` : error, values };
  }
  await startSession(userId);
  redirect(invite ? `/t/${invite.team_id}` : `${path}?sent=1`);
}

/** From a one-time link made with npm run password:link. */
export async function choosePassword(token: string, _: FormState, form: FormData): Promise<FormState> {
  const expired = "This link has expired or was already used. Ask for a new one.";
  const user = await linkOwner(hashToken(token));
  if (!user) return { error: expired };
  const password = secretField(form, "password");
  const problem = passwordProblem(password, [user.display_name, user.email]);
  if (problem) return { error: problem };
  const hash = await hashPassword(password);
  try {
    await inTransaction(async (tx) => {
      const used = await tx.query("delete from password_link where token_hash = $1 and expires_at > now() returning user_id", [hashToken(token)]);
      if (!used.rows.length) throw new Refused(expired);
      await setPassword(tx, user.id, hash);
    });
  } catch (e) { return { error: refusal(e) }; }
  await startSession(user.id);
  redirect("/");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser("/settings");
  const undo = await countTry("sign_in_email", user.email);
  if (!undo) return { error: TOO_MANY };
  const stored = await one<{ hash: string }>("select hash from user_password where user_id = $1", [user.id]);
  if (!(await verifyPassword(secretField(form, "current"), stored?.hash))) return { error: "Your current password is wrong." };
  await undo();
  const password = secretField(form, "password");
  const problem = passwordProblem(password, [user.display_name, user.email]);
  if (problem) return { error: problem };
  const hash = await hashPassword(password), keep = await sessionHash();
  await inTransaction((tx) => setPassword(tx, user.id, hash, keep));
  revalidatePath("/settings");
  return { message: "Password changed. Your other devices were signed out." };
}
