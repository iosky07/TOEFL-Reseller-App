import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { buttonClass, Card, EmptyState, Stat } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { BookingListRow } from "@/lib/database.types";
import { currentMonth, formatRupiah, isMonth, monthLabel, monthRange, remaining, shiftMonth } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Laporan" };

type Row = { name: string; count: number; total: number; paid: number; passed: number; decided: number };

export default async function ReportPage({ searchParams }: PageProps<"/laporan">) {
  await requireRole("reseller");
  const sp = await searchParams;
  const raw = Array.isArray(sp.month) ? sp.month[0] : sp.month;
  const month = isMonth(raw) ? raw : currentMonth();
  const { from, to } = monthRange(month);

  const supabase = await createClient();
  const { data } = await supabase
    .from("booking_list")
    .select("*")
    .gte("exam_at", from)
    .lt("exam_at", to)
    .neq("exam_status", "cancelled")
    .limit(5000);
  const rows: BookingListRow[] = data ?? [];

  const total = rows.reduce((s, b) => s + b.total, 0);
  const paid = rows.reduce((s, b) => s + Math.min(b.amount_paid, b.total), 0);
  const due = rows.reduce((s, b) => s + remaining(b.total, b.amount_paid), 0);
  const decided = rows.filter((b) => b.exam_status === "passed" || b.exam_status === "failed").length;
  const passed = rows.filter((b) => b.exam_status === "passed").length;

  const byService = new Map<string, Row>();
  for (const b of rows) {
    const r = byService.get(b.service_id) ?? { name: b.service_name, count: 0, total: 0, paid: 0, passed: 0, decided: 0 };
    r.count += 1;
    r.total += b.total;
    r.paid += Math.min(b.amount_paid, b.total);
    if (b.exam_status === "passed") r.passed += 1;
    if (b.exam_status === "passed" || b.exam_status === "failed") r.decided += 1;
    byService.set(b.service_id, r);
  }
  const services = [...byService.values()].sort((a, b) => b.total - a.total);
  const isCurrent = month === currentMonth();

  return (
    <>
      <PageHeader
        eyebrow="Berdasarkan tanggal ujian"
        title={`Laporan ${monthLabel(month)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/laporan?month=${shiftMonth(month, -1)}`} className={buttonClass.secondary} aria-label="Bulan sebelumnya">
              ← {monthLabel(shiftMonth(month, -1))}
            </Link>
            {!isCurrent && (
              <Link href={`/laporan?month=${shiftMonth(month, 1)}`} className={buttonClass.secondary} aria-label="Bulan berikutnya">
                {monthLabel(shiftMonth(month, 1))} →
              </Link>
            )}
            <a href={`/client/export?month=${month}`} className={buttonClass.secondary}>
              Export CSV
            </a>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Booking" value={String(rows.length)} hint={`${new Set(rows.map((b) => b.client_id)).size} client`} />
        <Stat label="Omzet" value={formatRupiah(total)} />
        <Stat label="Sudah dibayar" value={formatRupiah(paid)} tone="brand" />
        <Stat label="Belum dibayar" value={formatRupiah(due)} tone={due > 0 ? "warn" : undefined} hint={decided ? `${passed} dari ${decided} lulus target` : undefined} />
      </div>

      <Card title="Per layanan">
        {services.length === 0 ? (
          <EmptyState title="Belum ada ujian di bulan ini" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-2 pr-3 font-semibold">Layanan</th>
                  <th className="py-2 pr-3 text-right font-semibold">Booking</th>
                  <th className="py-2 pr-3 text-right font-semibold">Omzet</th>
                  <th className="py-2 pr-3 text-right font-semibold">Dibayar</th>
                  <th className="py-2 text-right font-semibold">Lulus target</th>
                </tr>
              </thead>
              <tbody>
                {services.map((r) => (
                  <tr key={r.name} className="border-b border-line-soft last:border-0">
                    <td className="py-2.5 pr-3 font-semibold">{r.name}</td>
                    <td className="py-2.5 pr-3 text-right">{r.count}</td>
                    <td className="py-2.5 pr-3 text-right">{formatRupiah(r.total)}</td>
                    <td className="py-2.5 pr-3 text-right">{formatRupiah(r.paid)}</td>
                    <td className="py-2.5 text-right">{r.decided ? `${r.passed} / ${r.decided}` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
