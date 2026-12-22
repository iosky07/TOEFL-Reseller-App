"use client";

import { useActionState, useState } from "react";
import { signIn, type LoginState } from "./actions";

export function LoginForm({ notice }: { notice?: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  const [showPassword, setShowPassword] = useState(false);
  const message = state.error ?? notice;

  return (
    <form action={action} className="flex flex-col gap-4">
      {message && (
        <p role="alert" className="rounded-xl bg-warn-soft px-3.5 py-3 text-sm font-medium text-warn">
          {message}
        </p>
      )}
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          placeholder="nama@email.com"
          className="h-11 rounded-xl border border-field bg-surface px-3.5 text-[15px] font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Password
        <span className="relative flex">
          <input
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            className="h-11 w-full rounded-xl border border-field bg-surface pl-3.5 pr-20 text-[15px] font-normal outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute inset-y-0 right-1 my-1 rounded-lg px-3 text-xs font-semibold text-muted hover:bg-hover"
          >
            {showPassword ? "Sembunyikan" : "Lihat"}
          </button>
        </span>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="mt-1 h-12 rounded-xl bg-brand text-[15px] font-bold text-on-brand hover:opacity-95 disabled:opacity-60"
      >
        {pending ? "Masuk…" : "Masuk"}
      </button>
    </form>
  );
}
