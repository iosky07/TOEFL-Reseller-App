import Link from "next/link";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/format";

export const inputClass =
  "h-11 w-full rounded-xl border border-field bg-surface px-3.5 text-[15px] font-normal text-ink outline-none placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand-soft disabled:opacity-60";

/** Same look as inputClass but without a fixed width, for compact rows. */
export const compactInputClass = inputClass.replace("h-11 w-full", "h-9 min-w-0").replace("text-[15px]", "text-sm");

export const buttonClass = {
  primary:
    "inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-on-brand hover:opacity-95 disabled:opacity-60",
  secondary:
    "inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-hover disabled:opacity-60",
  small:
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-[13px] font-semibold text-ink hover:bg-hover disabled:opacity-60",
  danger:
    "inline-flex h-9 items-center justify-center rounded-lg border border-bad-line bg-surface px-3 text-[13px] font-semibold text-bad hover:bg-hover",
};

const toneText: Record<Tone, string> = {
  brand: "text-brand-strong",
  warn: "text-warn",
  bad: "text-bad",
  info: "text-info",
  muted: "text-muted",
};
const toneDot: Record<Tone, string> = {
  brand: "bg-brand",
  warn: "bg-warn-dot",
  bad: "bg-bad-dot",
  info: "bg-info",
  muted: "bg-field",
};

export function StatusDot({ text, tone }: { text: string; tone: Tone }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${toneText[tone]}`}>
      <span className={`size-1.5 shrink-0 rounded-full ${toneDot[tone]}`} aria-hidden />
      {text}
    </span>
  );
}

export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-5 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-base font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: Tone }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-5">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={`text-2xl font-extrabold tracking-tight sm:text-[28px] ${tone ? toneText[tone] : ""}`}>{value}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-field px-6 py-12 text-center">
      <p className="text-base font-bold">{title}</p>
      {body && <p className="max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "brand" | "bad" }) {
  const cls = tone === "brand" ? "bg-brand-soft text-brand-strong" : tone === "bad" ? "bg-bad-line/40 text-bad" : "bg-warn-soft text-warn";
  return (
    <p role="status" className={`rounded-xl px-3.5 py-3 text-sm font-medium ${cls}`}>
      {children}
    </p>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm font-semibold text-brand-strong hover:underline">
      ← {children}
    </Link>
  );
}
