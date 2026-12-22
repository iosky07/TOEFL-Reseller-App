import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { buttonClass, Card, EmptyState, inputClass, Stat, StatusDot } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { PaymentListRow } from "@/lib/database.types";
import { currentMonth, formatExamDate, formatRupiah, monthLabel, monthRange, nowMs, remaining, type Tone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { recordManualPayment } from "./actions";

export const metadata: Metadata = { title: "Pembayaran" };

function attempt(p: PaymentListRow, now: number): { text: string; tone: Tone } {
  if (p.status === "paid") return { text: "Dibayar", tone: "brand" };
  if (p.status === "failed") return { text: "Gagal", tone: "bad" };
  if (p.status === "expired" || (p.expires_at && new Date(p.expires_at).getTime() < now)) return { text: "Kedaluwarsa", tone: "muted" };
  return { text: "Menunggu", tone: "warn" };
}

export default async function OwnerPaymentsPage() {
  await requireRole("owner");
  const supabase = await createClient();
  const now = nowMs();
  const month = currentMonth();
  const { from, to } = monthRange(month);
  const nowIso = new Date(now).toISOString();

  const [paidMonth, unpaid, pending, waiting, recent] = await Promise.all([
    supabase.from("payment_list").select("amount").eq("status", "paid").gte("paid_at", from).lt("paid_at", to).limit(10000),
    supabase.from("booking_list").select("total, amount_paid").in("payment_status", ["unpaid", "partial"]).neq("exam_status", "cancelled").limit(10000),
    supabase.from("payment_list").select("id", { count: "exact", head: true }).eq("status", "pending").gt("expires_at", nowIso),
    supabase.from("booking_list").select("id", { count: "exact", head: true }).in("exam_status", ["scheduled", "waiting_result"]).lt("exam_at", nowIso),
    supabase.from("payment_list").select("*").order("created_at", { ascending: false }).limit(40),
  ]);

  const income = (paidMonth.data ?? []).reduce((s, p) => s + p.amount, 0);
  const outstanding = (unpaid.data ?? []).reduce((s, b) => s + remaining(b.total, b.amount_paid), 0);
  const rows: PaymentListRow[] = recent.data ?? [];

  return (
    <>
      <PageHeader eyebrow="Area owner" title="Pembayaran" />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={`Pemasukan ${monthLabel(month)}`} value={formatRupiah(income)} tone="brand" hint={`${paidMonth.data?.length ?? 0} pembayaran`} />
        <Stat label="Belum lunas" value={formatRupiah(outstanding)} tone={outstanding ? "warn" : undefined} hint={`${unpaid.data?.length ?? 0} booking`} />
        <Stat label="QRIS menunggu dibayar" value={String(pending.count ?? 0)} hint="Masih berlaku" />
        <Stat label="Hasil perlu diisi" value={String(waiting.count ?? 0)} hint="Ujian sudah lewat" />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card title="Pembayaran terbaru">
          {rows.length === 0 ? (
            <EmptyState title="Belum ada pembayaran" body="QRIS yang dibuat reseller dan pembayaran yang masuk akan muncul di sini." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2 pr-3 font-semibold">Waktu</th>
                    <th className="py-2 pr-3 font-semibold">Booking</th>
                    <th className="py-2 pr-3 font-semibold">Reseller</th>
                    <th className="py-2 pr-3 text-right font-semibold">Nominal</th>
                    <th className="py-2 pr-3 font-semibold">Cara</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id} className="border-b border-line-soft last:border-0">
                      <td className="whitespace-nowrap py-2.5 pr-3">{formatExamDate(p.paid_at ?? p.created_at)}</td>
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold">{p.client_name}</span>
                        <div className="text-xs text-muted">{p.booking_code}</div>
                      </td>
                      <td className="py-2.5 pr-3">{p.reseller_name}</td>
                      <td className="py-2.5 pr-3 text-right">{formatRupiah(p.amount)}</td>
                      <td className="py-2.5 pr-3">{p.method === "qris" ? (p.provider === "simulasi" ? "QRIS (simulasi)" : "QRIS") : "Manual"}</td>
                      <td className="py-2.5">
                        <StatusDot {...attempt(p, now)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Catat pembayaran manual">
          <p className="mb-3 text-[13px] text-muted">Untuk transfer atau tunai di luar QRIS. Status booking ikut terupdate otomatis.</p>
          <ActionForm action={recordManualPayment} submitLabel="Catat pembayaran" buttonClassName={buttonClass.primary} className="flex flex-col gap-3" resetOnSuccess>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              Kode booking
              <input name="code" required placeholder="GR-…" className={`${inputClass} uppercase`} />
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              Nominal (Rp)
              <input name="amount" required inputMode="numeric" className={inputClass} />
            </label>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
