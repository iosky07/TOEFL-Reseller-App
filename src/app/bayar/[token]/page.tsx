import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import type { PublicBooking } from "@/lib/database.types";
import { formatExamDate, formatRupiah, remaining, waLink } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Pembayaran", robots: { index: false, follow: false } };

const statusText: Record<PublicBooking["payment_status"], { text: string; cls: string }> = {
  unpaid: { text: "Belum dibayar", cls: "bg-warn-soft text-warn" },
  partial: { text: "Belum lunas", cls: "bg-warn-soft text-warn" },
  paid: { text: "Lunas", cls: "bg-brand-soft text-brand-strong" },
  refunded: { text: "Refund", cls: "bg-hover text-muted" },
};

export default async function PayPage({ params }: PageProps<"/bayar/[token]">) {
  const { token } = await params;
  if (!isSupabaseConfigured || !/^[0-9a-f]{48}$/.test(token)) notFound();

  const { data } = await createPublicClient().rpc("get_public_booking", { p_token: token });
  const b = (data as PublicBooking[] | null)?.[0];
  if (!b) notFound();

  const due = remaining(b.total, b.amount_paid);
  const status = statusText[b.payment_status];
  const initial = b.reseller_name.trim().charAt(0).toUpperCase() || "R";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-4 px-4 py-6">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand text-lg font-extrabold text-on-brand">{initial}</span>
          <div className="flex flex-col">
            <span className="font-bold">{b.reseller_name}</span>
            <span className="text-[13px] text-muted">Invoice {b.code}</span>
          </div>
        </div>
        <ThemeToggle compact />
      </header>

      <section className="rounded-2xl border border-line bg-surface p-6">
        {due > 0 ? (
          <>
            <p className="text-sm text-muted">Halo {b.client_name}, sisa pembayaran kamu</p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight">{formatRupiah(due)}</p>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Halo {b.client_name}</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-brand-strong">Sudah lunas ✓</p>
          </>
        )}
      </section>

      {due > 0 && (
        <section className="rounded-2xl border border-dashed border-field bg-surface p-6 text-center">
          <p className="font-bold">Pembayaran QRIS segera tersedia</p>
          <p className="mt-1 text-sm text-muted">Kode QRIS akan muncul di halaman ini. Status jadi Lunas otomatis setelah kamu bayar.</p>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-base font-bold">Invoice</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.cls}`}>{status.text}</span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
          <dt className="text-muted">Layanan</dt>
          <dd className="text-right font-semibold">
            {b.service_name} · {b.package_label}
          </dd>
          <dt className="text-muted">Jadwal</dt>
          <dd className="text-right font-semibold">{formatExamDate(b.exam_at)} WIB</dd>
          <dt className="border-t border-line pt-2.5 text-muted">Harga</dt>
          <dd className="border-t border-line pt-2.5 text-right">{formatRupiah(b.price)}</dd>
          {b.discount > 0 && (
            <>
              <dt className="text-brand-strong">Promo</dt>
              <dd className="text-right text-brand-strong">− {formatRupiah(b.discount)}</dd>
            </>
          )}
          <dt className="text-muted">Sudah dibayar</dt>
          <dd className="text-right">− {formatRupiah(b.amount_paid)}</dd>
          <dt className="font-bold">Sisa</dt>
          <dd className="text-right font-bold">{formatRupiah(due)}</dd>
        </dl>
      </section>

      <footer className="mt-2 flex flex-col items-center gap-1 text-center text-[13px] text-muted">
        {b.reseller_whatsapp && (
          <p>
            Ada pertanyaan?{" "}
            <a href={waLink(b.reseller_whatsapp, `Halo, saya ${b.client_name} (invoice ${b.code}).`)} className="font-semibold text-brand-strong">
              Chat {b.reseller_name}
            </a>
          </p>
        )}
        <p>Link ini pribadi. Jangan dibagikan ke orang lain.</p>
      </footer>
    </main>
  );
}
