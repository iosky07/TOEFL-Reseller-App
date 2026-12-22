import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import type { PublicBooking, PublicQris } from "@/lib/database.types";
import { qrDataUrl } from "@/lib/qr";
import { AutoRefresh, PrintButton, QrButtons } from "./pay-actions";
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

  const supabase = createPublicClient();
  const [{ data }, { data: qrisData }] = await Promise.all([
    supabase.rpc("get_public_booking", { p_token: token }),
    supabase.rpc("get_public_qris", { p_token: token }),
  ]);
  const b = (data as PublicBooking[] | null)?.[0];
  if (!b) notFound();
  const qris = (qrisData as PublicQris[] | null)?.[0];
  const qrImage = qris ? await qrDataUrl(qris.qris_payload) : null;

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

      {due > 0 && qris && qrImage && (
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 print:hidden">
          <AutoRefresh />
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold">Scan QRIS untuk bayar</h2>
            <span className="shrink-0 text-lg font-extrabold">{formatRupiah(qris.amount)}</span>
          </div>
          {qris.expires_at && (
            <p className="self-start rounded-full bg-warn-soft px-3 py-1 text-[13px] font-semibold text-warn">
              QRIS berlaku sampai {formatExamDate(qris.expires_at)} WIB
            </p>
          )}
          <div className="mx-auto flex w-full max-w-64 flex-col items-center gap-2 rounded-2xl border border-line bg-white p-4 text-[#17191C]">
            <span className="text-sm font-extrabold tracking-widest">QRIS</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrImage} alt={`QRIS pembayaran ${formatRupiah(qris.amount)}`} width={220} height={220} />
            <span className="text-center text-xs uppercase">{b.reseller_name} · prototipe</span>
          </div>
          <p className="text-center text-sm text-muted">
            Bisa dibayar dengan semua m-banking dan e-wallet. Status otomatis jadi Lunas setelah bayar.
          </p>
          <QrButtons token={token} paymentId={qris.payment_id} qrImage={qrImage} code={b.code} simulate={qris.simulate} />
        </section>
      )}

      {due > 0 && !qris && (
        <section className="rounded-2xl border border-dashed border-field bg-surface p-6 text-center print:hidden">
          <p className="font-bold">Belum ada QRIS aktif</p>
          <p className="mt-1 text-sm text-muted">Minta {b.reseller_name} membuat QRIS untuk tagihan ini. Halaman ini akan menampilkannya.</p>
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
        <div className="mt-5 grid grid-cols-2 gap-2 print:hidden">
          <PrintButton />
          {b.reseller_whatsapp && (
            <a
              href={waLink(b.reseller_whatsapp, `Halo, saya ${b.client_name} (invoice ${b.code}).`)}
              className="flex h-12 items-center justify-center rounded-xl border border-line bg-surface text-[15px] font-semibold hover:bg-hover"
            >
              Chat via WhatsApp
            </a>
          )}
        </div>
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
