"use client";

import { useActionState, type ReactNode } from "react";

type State = { error?: string; ok?: string };
type Tracked = State & { n?: number };

type Props = {
  action: (prev: State, formData: FormData) => Promise<State>;
  children: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
  buttonClassName: string;
  /** Clears the form fields after a successful save. */
  resetOnSuccess?: boolean;
};

export function ActionForm({ action, children, submitLabel, pendingLabel = "Menyimpan…", className, buttonClassName, resetOnSuccess }: Props) {
  const [state, formAction, pending] = useActionState<Tracked, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    return { ...result, n: (prev.n ?? 0) + (result.ok ? 1 : 0) };
  }, {});

  return (
    <form action={formAction} className={className} key={resetOnSuccess ? state.n : undefined}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClassName}>
          {pending ? pendingLabel : submitLabel}
        </button>
        <span role="status" className={`text-[13px] font-medium ${state.error ? "text-bad" : "text-brand-strong"}`}>
          {state.error ?? state.ok ?? ""}
        </span>
      </div>
    </form>
  );
}
