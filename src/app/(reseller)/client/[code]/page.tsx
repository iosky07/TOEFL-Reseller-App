import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app-shell";
import { CopyButton } from "@/components/copy-button";
import { BackLink, buttonClass, Card, StatusDot } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { BookingListRow, Payment } from "@/lib/database.types";
import {
  examLabel,
  formatDate,
  formatExamDate,
  formatRupiah,
  formatWhatsapp,
  paymentLabel,
  paymentMessage,
  remaining,
  waLink,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { appOrigin, payPath } from "@/lib/url";
import { ClientForm } from "./client-form";

export const metadata: Metadata = { title: "Detail booking" };

const attemptLabel: Record<Payment["status"], string> = {
  pending: "Menunggu dibayar",
  paid: "Dibayar",
  expired: "Kedaluwarsa",
  failed: "Gagal",
};

export default async function BookingDetailPage({ params }: PageProps<"/client/[code]">) {
  const user = await requireRole("reseller");
  const { code } = await params;
  const supabase = await createClient();

  const { data } = await supabase.from("booking_list").select("*").eq("code", code).maybeSingle();
  if (!data) notFound();
  const b = data as BookingListRow;

  const { data: payments } = await supabase
    .from("payments")
    .select("id, amount, method, status, paid_at, created_at, expires_at")
    .eq("booking_id", b.id)
    .order("created_at", { ascending: false });

  const due = remaining(b.total, b.amount_paid);
  const pay = paymentLabel(b.payment_status, b.total, b.amount_paid);
  const exam = examLabel(b.exam_status, b.score);
  const url = `${await appOrigin()}${payPath(b.public_token)}`;
  const linkExpired = new Date(b.public_token_expires_at) < new Date();
  const message = paymentMessage(b, url, user.display_name || "kami");

  return (
    <>
      <div className="mb-2">
        <BackLink href="/client">Client</BackLink>
      </div>
      <PageHeader eyebrow={`Booking ${b.code}`} title={b.client_name} />

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <Card title="Ujian">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
              <dt className="text-muted">Layanan</dt>
              <dd className="font-semibold">
                {b.service_name} · {b.package_label}
              </dd>
              <dt className="text-muted">Jadwal</dt>
              <dd className="font-semibold">{formatExamDate(b.exam_at)} WIB</dd>
              {b.institution && (
                <>
                  <dt className="text-muted">Lembaga</dt>
                  <dd>{b.institution}</dd>
                </>
              )}
              <dt className="text-muted">Hasil</dt>
              <dd>
                <StatusDot {...exam} />
              </dd>
              {b.certificate_url && (
                <>
                  <dt className="text-muted">Sertifikat</dt>
                  <dd>
                    <a href={b.certificate_url} target="_blank" rel="noreferrer" className="font-semibold text-brand-strong hover:underline">
                      Lihat sertifikat
                    </a>
                  </dd>
                </>
              )}
            </dl>
          </Card>

          <Card title="Pembayaran" action={<StatusDot {...pay} />}>
            <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-sm">
              <dt className="text-muted">Harga</dt>
              <dd className="text-right">{formatRupiah(b.price)}</dd>
              {b.discount > 0 && (
                <>
                  <dt className="text-brand-strong">Promo</dt>
                  <dd className="text-right text-brand-strong">− {formatRupiah(b.discount)}</dd>
                </>
              )}
              <dt className="text-muted">Sudah dibayar</dt>
              <dd className="text-right">{formatRupiah(b.amount_paid)}</dd>
              <dt className="border-t border-line pt-2 font-bold">Sisa</dt>
              <dd className="border-t border-line pt-2 text-right font-bold">{formatRupiah(due)}</dd>
            </dl>
            <p className="mt-3 text-[13px] text-muted">
              {b.payment_plan === "down_payment"
                ? `Client bayar DP dulu (minimal ${formatRupiah(Math.min(b.min_down_payment, b.total))}), lunas setelah ujian.`
                : "Client bayar lunas di awal."}{" "}
              Status jadi Lunas otomatis begitu pembayaran masuk.
            </p>

            {payments && payments.length > 0 && (
              <table className="mt-4 w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2 font-semibold">Tanggal</th>
                    <th className="py-2 font-semibold">Nominal</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-b border-line-soft last:border-0">
                      <td className="py-2">{formatDate(p.paid_at ?? p.created_at)}</td>
                      <td className="py-2">{formatRupiah(p.amount)}</td>
                      <td className="py-2">{attemptLabel[p.status]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card title="Link pembayaran client">
            {linkExpired ? (
              <p className="text-sm text-bad">Link ini sudah kedaluwarsa. Hubungi owner untuk membuat yang baru.</p>
            ) : (
              <>
                <p className="mb-3 text-[13px] text-muted">
                  Client membuka link ini untuk melihat invoice dan membayar lewat QRIS. Tanpa login. Jangan dibagikan ke orang lain.
                </p>
                <p className="mb-3 break-all rounded-xl bg-bg px-3 py-2.5 font-mono text-xs">{url}</p>
                <div className="flex flex-col gap-2">
                  {due > 0 && (
                    <a href={waLink(b.client_whatsapp, message)} target="_blank" rel="noreferrer" className={buttonClass.primary}>
                      Kirim ke WhatsApp client
                    </a>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <CopyButton text={url} className={buttonClass.secondary} />
                    <a href={payPath(b.public_token)} target="_blank" rel="noreferrer" className={buttonClass.secondary}>
                      Lihat halaman
                    </a>
                  </div>
                </div>
              </>
            )}
          </Card>

          <Card title="Data client">
            <p className="mb-3 text-[13px] text-muted">{formatWhatsapp(b.client_whatsapp)}</p>
            <ClientForm id={b.client_id} name={b.client_name} whatsapp={b.client_whatsapp} institution={b.client_institution} />
          </Card>
        </div>
      </div>
    </>
  );
}
