"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Flash } from "@/components/ui";
import { changePassword, choosePassword, joinWithNewAccount, signIn, signUp, type FormState } from "./actions";

const empty: FormState = {};

function Password({ name = "password", label, isNew = false }: { name?: string; label: string; isNew?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <div className="mt-1 flex gap-2">
        <input id={name} name={name} className="input mt-0" type={shown ? "text" : "password"} required
          autoComplete={isNew ? "new-password" : "current-password"} autoCapitalize="none" spellCheck={false} aria-describedby={isNew ? `${name}-hint` : undefined} />
        <button type="button" className="btn btn-small" aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"}</button>
      </div>
      {isNew && <p id={`${name}-hint`} className="muted mt-1">At least 12 characters. A few unrelated words work well.</p>}
    </div>
  );
}

const Name = ({ value }: { value?: string }) => (
  <label className="label">Your name<input className="input" name="name" defaultValue={value} autoComplete="name" maxLength={80} required /></label>
);
const Email = ({ value, fixed }: { value?: string; fixed?: boolean }) => (
  <label className="label">Email<input className="input" type="email" name="email" defaultValue={value} readOnly={fixed} autoComplete="username" maxLength={254} required /></label>
);

export function SignInForm({ next }: { next: string }) {
  const [state, action, busy] = useActionState(signIn, empty);
  return (
    <form action={action} className="card space-y-3">
      <h2>Sign in</h2>
      <Flash error={state.error} />
      <input type="hidden" name="next" value={next} />
      <Email value={state.values?.email} />
      <Password label="Password" />
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <p className="muted">Forgot your password? Ask whoever gave you access to SportNexIQ for a reset link.</p>
    </form>
  );
}

/** `signedIn` is for someone who already has an account and only needs a club. */
export function SignUpForm({ signedIn }: { signedIn: boolean }) {
  const [state, action, busy] = useActionState(signUp, empty);
  return (
    <form action={action} className="card space-y-3">
      <p>{signedIn ? "Enter your sign-up code to start your own club. You keep the teams you're already on." : "You need a sign-up code to create teams. To join a team that's already here, open the invite or link its manager gave you."}</p>
      <Flash error={state.error} />
      <label className="label">Sign-up code<input className="input uppercase" name="code" defaultValue={state.values?.code} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={60} required /></label>
      {!signedIn && <><Name value={state.values?.name} /><Email value={state.values?.email} /><Password label="Password" isNew /></>}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "One moment…" : signedIn ? "Start my club" : "Create my account"}</button>
    </form>
  );
}

/** `invitedEmail` is set for a personal invite. Without it, the person asks to join and waits for approval. */
export function JoinForm({ code, invitedEmail }: { code: string; invitedEmail?: string }) {
  const [state, action, busy] = useActionState(joinWithNewAccount.bind(null, code), empty);
  return (
    <form action={action} className="card space-y-3">
      <h2>Create your account</h2>
      <Flash error={state.error} />
      <Name value={state.values?.name} />
      <Email value={invitedEmail ?? state.values?.email} fixed={!!invitedEmail} />
      <Password label="Password" isNew />
      {!invitedEmail && <JoinFields role={state.values?.role} playerName={state.values?.player_name} />}
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "One moment…" : invitedEmail ? "Create account and accept" : "Create account and ask to join"}</button>
      {!invitedEmail && <Link className="link" href={`/sign-in?next=${encodeURIComponent(`/join/${code}`)}`}>I already have an account</Link>}
    </form>
  );
}

export const JoinFields = ({ role, playerName }: { role?: string; playerName?: string }) => (
  <>
    {/* The key makes the list keep its choice when the form is shown again. */}
    <label className="label">I am a
      <select key={role} name="role" className="input" defaultValue={role}><option value="parent">Parent</option><option value="player">Player</option><option value="contributor">Contributor (stat tracker)</option></select>
    </label>
    <label className="label">Player's name (yours, or your child's)<input name="player_name" className="input" defaultValue={playerName} maxLength={100} /></label>
  </>
);

export function ChoosePasswordForm({ token, email }: { token: string; email: string }) {
  const [state, action, busy] = useActionState(choosePassword.bind(null, token), empty);
  return (
    <form action={action} className="card space-y-3">
      <Flash error={state.error} />
      <Email value={email} fixed />
      <Password label="New password" isNew />
      <p className="muted">This signs you out on your other devices.</p>
      <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
    </form>
  );
}

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, action, busy] = useActionState(changePassword, empty);
  return (
    <form action={action} className="card space-y-3">
      <h2>Change password</h2>
      <Flash error={state.error} message={state.message} />
      {/* Tells a password manager which account this is. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <Password name="current" label="Current password" />
      <Password label="New password" isNew />
      <button className="btn w-full" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}
