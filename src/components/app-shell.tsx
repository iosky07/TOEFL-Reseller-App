import type { ReactNode } from "react";
import { signOut } from "@/app/login/actions";
import { LogoutIcon } from "./icons";
import { NavLinks, type NavItem } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

type Props = {
  name: string;
  roleLabel: string;
  nav: NavItem[];
  footer?: ReactNode;
  children: ReactNode;
};

export function AppShell({ name, roleLabel, nav, footer, children }: Props) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex flex-col gap-4 border-b border-line bg-side px-4 py-4 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:gap-7 md:border-b-0 md:border-r md:py-6">
        <div className="flex items-center gap-2.5 px-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-brand font-extrabold text-on-brand">
            {initial}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-bold">{name}</span>
            <span className="text-xs text-muted">{roleLabel}</span>
          </span>
        </div>
        <NavLinks items={nav} />
        <div className="hidden flex-col gap-2 md:mt-auto md:flex">
          {footer}
          <ThemeToggle />
          <form action={signOut}>
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-nav-ink hover:bg-hover hover:text-ink"
            >
              <LogoutIcon />
              Keluar
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 md:px-10 md:py-8">{children}</main>
      <div className="flex gap-2 border-t border-line bg-side px-4 py-3 md:hidden">
        <ThemeToggle />
        <form action={signOut} className="shrink-0">
          <button type="submit" className="h-full rounded-xl border border-line bg-surface px-4 text-sm font-semibold">
            Keluar
          </button>
        </form>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, actions }: { eyebrow?: string; title: string; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {eyebrow && <span className="text-sm text-muted">{eyebrow}</span>}
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      </div>
      {actions}
    </header>
  );
}

export function ComingSoon({ items }: { items: string[] }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <h2 className="text-base font-bold">Segera dibuat</h2>
      <p className="mt-1 text-sm text-muted">Halaman ini disiapkan. Isinya dibangun di tahap berikutnya:</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
