import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { buttonClass, EmptyState, inputClass, StatusDot } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { bookingListQuery, PAGE_SIZE, readBookingQuery, type BookingFilter } from "@/lib/bookings";
import type { BookingListRow } from "@/lib/database.types";
import {
  currentMonth,
  examLabel,
  formatExamDate,
  formatRupiah,
  formatWhatsapp,
  monthLabel,
  paymentLabel,
  shiftMonth,
} from "@/lib/format";

export const metadata: Metadata = { title: "Client" };

const tabs: { key: BookingFilter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "unpaid", label: "Belum lunas" },
  { key: "waiting", label: "Menunggu hasil" },
];

export default async function ClientsPage({ searchParams }: PageProps<"/client">) {
  await requireRole("reseller");
  const query = readBookingQuery(await searchParams);
  const from = (query.page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  const [list, unpaid, waiting] = await Promise.all([
    bookingListQuery(supabase, query, { count: true })
      .order("exam_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1),
    bookingListQuery(supabase, { ...query, filter: "unpaid" }, { count: true }).limit(1),
    bookingListQuery(supabase, { ...query, filter: "waiting" }, { count: true }).limit(1),
  ]);

  const rows: BookingListRow[] = list.data ?? [];
  const total = list.count ?? 0;
  const counts: Record<BookingFilter, number | null> = { all: null, unpaid: unpaid.count ?? 0, waiting: waiting.count ?? 0 };

  const href = (patch: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    const merged = { q: query.q, status: query.filter === "all" ? "" : query.filter, month: query.month, page: "", ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, String(v));
    const s = params.toString();
    return s ? `/client?${s}` : "/client";
  };

  const exportParams = new URLSearchParams();
  if (query.q) exportParams.set("q", query.q);
  if (query.filter !== "all") exportParams.set("status", query.filter);
  if (query.month) exportParams.set("month", query.month);

  const thisMonth = currentMonth();
  const months = [1, 0, -1, -2, -3, -4, -5].map((d) => shiftMonth(thisMonth, d));

  return (
    <>
      <PageHeader
        eyebrow={`${total} booking${counts.unpaid ? ` · ${counts.unpaid} belum lunas` : ""}`}
        title="Client"
        actions={
          <div className="flex gap-2">
            <a href={`/client/export${exportParams.size ? `?${exportParams}` : ""}`} className={buttonClass.secondary}>
              Export CSV
            </a>
            <Link href="/booking" className={buttonClass.primary}>
              + Booking baru
            </Link>
          </div>
        }
      />

      <form className="mb-4 flex flex-wrap items-center gap-2" action="/client">
        <input
          type="search"
          name="q"
          defaultValue={query.q}
          placeholder="Cari nama, nomor WA, kode booking"
          aria-label="Cari"
          className={`${inputClass} min-w-56 flex-1`}
        />
        {query.filter !== "all" && <input type="hidden" name="status" value={query.filter} />}
        <select name="month" defaultValue={query.month} aria-label="Bulan ujian" className={`${inputClass} w-auto`}>
          <option value="">Semua bulan</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonClass.secondary}>
          Cari
        </button>
      </form>

      <nav aria-label="Filter status" className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => {
          const active = query.filter === t.key;
          return (
            <Link
              key={t.key}
              href={href({ status: t.key === "all" ? "" : t.key })}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-4 py-2 text-[13px] font-semibold ${
                active ? "bg-ink text-bg" : "border border-line bg-surface text-ink hover:bg-hover"
              }`}
            >
              {t.label}
              {counts[t.key] != null && ` · ${counts[t.key]}`}
            </Link>
          );
        })}
      </nav>

      {list.error ? (
        <EmptyState title="Data belum bisa dimuat" body="Coba muat ulang halaman ini sebentar lagi." />
      ) : rows.length === 0 ? (
        <EmptyState
          title={query.q || query.month || query.filter !== "all" ? "Tidak ada yang cocok" : "Belum ada booking"}
          body={query.q || query.month || query.filter !== "all" ? "Coba ubah pencarian atau filternya." : "Booking pertama kamu akan muncul di sini."}
          action={
            <Link href="/booking" className={buttonClass.primary}>
              + Booking baru
            </Link>
          }
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-line bg-surface md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-4 py-3 font-semibold">Client</th>
                  <th className="px-4 py-3 font-semibold">Layanan</th>
                  <th className="px-4 py-3 font-semibold">Ujian</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Pembayaran</th>
                  <th className="px-4 py-3 font-semibold">Hasil</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Buka</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const pay = paymentLabel(b.payment_status, b.total, b.amount_paid);
                  const exam = examLabel(b.exam_status, b.score);
                  return (
                    <tr key={b.id} className="border-b border-line-soft last:border-0 hover:bg-hover/50">
                      <td className="px-4 py-3">
                        <Link href={`/client/${b.code}`} className="font-semibold hover:underline">
                          {b.client_name}
                        </Link>
                        <div className="text-xs text-muted">{formatWhatsapp(b.client_whatsapp)}</div>
                      </td>
                      <td className="px-4 py-3">
                        {b.service_name} · {b.package_label}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{formatExamDate(b.exam_at)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">{formatRupiah(b.total)}</td>
                      <td className="px-4 py-3">
                        <StatusDot {...pay} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusDot {...exam} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link href={`/client/${b.code}`} className={buttonClass.small}>
                          Buka
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((b) => {
              const pay = paymentLabel(b.payment_status, b.total, b.amount_paid);
              const exam = examLabel(b.exam_status, b.score);
              return (
                <li key={b.id}>
                  <Link href={`/client/${b.code}`} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-4">
                    <span className="flex items-start justify-between gap-3">
                      <span className="font-semibold">{b.client_name}</span>
                      <span className="text-sm font-semibold">{formatRupiah(b.total)}</span>
                    </span>
                    <span className="text-[13px] text-muted">
                      {b.service_name} · {b.package_label}
                    </span>
                    <span className="text-[13px] text-muted">{formatExamDate(b.exam_at)}</span>
                    <span className="flex gap-4">
                      <StatusDot {...pay} />
                      <StatusDot {...exam} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-3 text-[13px] text-muted">
            <span>
              {from + 1}–{from + rows.length} dari {total}
            </span>
            <div className="flex gap-2">
              {query.page > 1 && (
                <Link href={href({ page: query.page - 1 })} className={buttonClass.small}>
                  Sebelumnya
                </Link>
              )}
              {from + rows.length < total && (
                <Link href={href({ page: query.page + 1 })} className={buttonClass.small}>
                  Berikutnya
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
