"use client";

import { useActionState } from "react";
import { login } from "./actions";

export function LoginForm({ next, configured }: { next: string; configured: boolean }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action}>
      <div className="cms-brand" aria-label="TalkTrend CMS">
        <span>TALK</span>
        <span>TREND</span>
        <small>CMS</small>
      </div>
      <div>
        <h1 className="cms-login-title">Sign in</h1>
        <p className="cms-hint">Enter the admin password to manage TalkTrend.</p>
      </div>
      {!configured && (
        <p className="cms-notice" data-tone="warn">
          Sign-in is switched off: set CMS_ADMIN_PASSWORD and CMS_SESSION_SECRET in the server environment, then restart.
        </p>
      )}
      <input type="hidden" name="next" value={next} />
      <label className="cms-field">
        <span>Admin password</span>
        <input type="password" name="password" autoComplete="current-password" required autoFocus disabled={!configured} aria-invalid={state?.error ? true : undefined} />
      </label>
      {state?.error && (
        <p className="cms-notice" data-tone="error" role="alert">
          {state.error}
        </p>
      )}
      <button className="cms-btn cms-btn-primary" type="submit" disabled={pending || !configured}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
