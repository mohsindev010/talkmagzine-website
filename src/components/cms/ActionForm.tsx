"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";

export type ActionState = { ok: boolean; message: string; id?: number } | undefined;

/**
 * A form posting to a server action, showing the result above the buttons.
 * `afterSave` (with {id}) navigates once a save succeeds, e.g. from "new" to the saved item.
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  afterSave,
  className = "cms-grid",
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  submitLabel?: string;
  afterSave?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok && afterSave) router.replace(afterSave.replace("{id}", String(state.id ?? "")), { scroll: false });
    else if (state?.ok) router.refresh();
  }, [state, afterSave, router]);
  return (
    <form action={formAction} className={className}>
      {children}
      {state && (
        <p className="cms-notice" data-tone={state.ok ? "ok" : "error"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </p>
      )}
      <div className="cms-actions">
        <button type="submit" className="cms-btn cms-btn-primary" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
