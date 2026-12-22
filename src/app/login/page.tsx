import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const notice = !isSupabaseConfigured
    ? "Database belum dihubungkan, jadi login belum bisa dipakai."
    : error === "inactive"
      ? "Akun ini dinonaktifkan. Hubungi owner."
      : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="absolute right-4 top-4">
        <ThemeToggle compact />
      </div>
      <section className="w-full max-w-sm rounded-2xl border border-line bg-surface p-7 shadow-sm">
        <div className="mb-6 flex flex-col gap-2">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand text-lg font-extrabold text-on-brand">
            R
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight">Masuk</h1>
          <p className="text-sm text-muted">
            Akun reseller dibuat oleh owner. Belum punya akun? Hubungi owner.
          </p>
        </div>
        <LoginForm notice={notice} />
      </section>
    </main>
  );
}
