import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { buttonClass, Card, EmptyState, Stat, StatusDot } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { BookingListRow } from "@/lib/database.types";
import { currentMonth, formatExamDate, formatRupiah, monthRange, paymentLabel, remaining, TIME_ZONE } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const DAY = 24 * 60 * 60 * 1000;

export default async function HomePage() {
  const user = await requireRole("reseller");
  const supabase = await createClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const weekIso = new Date(now.getTime() + 7 * DAY).toISOString();
  const { from: monthFrom, to: monthTo } = monthRange(currentMonth(now));

  const [upcoming, unpaid, waiting, monthResults, recentResults, draft] = await Promise.all([
    supabase
      .from("booking_list")
      .select("*")
      .gte("exam_at", nowIso)
      .neq("exam_status", "cancelled")
      .order("exam_at")
      .limit(50),
    supabase
      .from("booking_list")
      .select("*")
      .in("payment_status", ["unpaid", "partial"])
      .neq("exam_status", "cancelled")
      .order("exam_at")
      .limit(500),
    supabase.from("booking_list").select("id", { count: "exact", head: true }).eq("exam_status", "waiting_result"),
    supabase.from("booking_list").select("exam_status").gte("exam_at", monthFrom).lt("exam_at", monthTo).in("exam_status", ["passed", "failed"]),
    supabase
      .from("booking_list")
      .select("id", { count: "exact", head: true })
      .in("exam_status", ["passed", "failed"])
      .gte("exam_at", new Date(now.getTime() - 14 * DAY).toISOString()),
    supabase.from("booking_drafts").select("data, updated_at").eq("reseller_id", user.id).maybeSingle(),
  ]);

  const upcomingRows: BookingListRow[] = upcoming.data ?? [];
  const unpaidRows: BookingListRow[] = unpaid.data ?? [];
  const thisWeek = upcomingRows.filter((b) => b.exam_at < weekIso).length;
  const outstanding = unpaidRows.reduce((sum, b) => sum + remaining(b.total, b.amount_paid), 0);
  const passed = (monthResults.data ?? []).filter((r) => r.exam_status === "passed").length;
  const decided = monthResults.data?.length ?? 0;
  const urgent = unpaidRows.filter((b) => new Date(b.exam_at).getTime() - now.getTime() < 3 * DAY).slice(0, 4);
  const draftCount = Array.isArray((draft.data?.data as { entries?: unknown[] } | null)?.entries)
    ? ((draft.data?.data as { entries: unknown[] }).entries.length ?? 0)
    : 0;

  const today = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: TIME_ZONE }).format(now);
  const actions: { key: string; title: string; hint: string; href: string; cta: string; tone: "warn" | "info" | "brand" }[] = [
    ...urgent.map((b) => ({
      key: b.id,
      title: `${b.client_name} belum melunasi ${formatRupiah(remaining(b.total, b.amount_paid))}`,
      hint: `Ujian ${formatExamDate(b.exam_at)}`,
      href: `/client/${b.code}`,
      cta: "Kirim link",
      tone: "warn" as const,
    })),
    ...(draftCount > 0
      ? [{ key: "draft", title: `Draft booking: ${draftCount} client`, hint: "Tersimpan otomatis", href: "/booking", cta: "Lanjutkan", tone: "info" as const }]
      : []),
    ...((recentResults.count ?? 0) > 0
      ? [
          {
            key: "results",
            title: `Hasil keluar: ${recentResults.count} client`,
            hint: "Dua minggu terakhir",
            href: "/laporan",
            cta: "Lihat",
            tone: "brand" as const,
          },
        ]
      : []),
  ];

  const toneCls = { warn: "bg-warn-soft", info: "bg-info-soft", brand: "bg-brand-soft" };
  const dotCls = { warn: "bg-warn-dot", info: "bg-info", brand: "bg-brand" };

  return (
    <>
      <PageHeader
        eyebrow={today}
        title={`Halo, ${user.display_name || "Reseller"}`}
        actions={
          <Link href="/booking" className={buttonClass.primary}>
            + Booking baru
          </Link>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Ujian minggu ini" value={String(thisWeek)} hint="7 hari ke depan" />
        <Stat label="Belum lunas" value={formatRupiah(outstanding)} hint={`${unpaidRows.length} booking`} tone={outstanding > 0 ? "warn" : undefined} />
        <Stat label="Menunggu hasil" value={String(waiting.count ?? 0)} hint="Hasil diisi owner" />
        <Stat label="Berhasil bulan ini" value={decided ? `${passed} / ${decided}` : "–"} hint={decided ? `${Math.round((passed / decided) * 100)}% lulus target` : "Belum ada hasil"} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Card title="Perlu tindakan">
          {actions.length === 0 ? (
            <p className="text-sm text-muted">Tidak ada yang perlu ditindaklanjuti. Mantap!</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {actions.map((a) => (
                <li key={a.key}>
                  <Link href={a.href} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 ${toneCls[a.tone]}`}>
                    <span className={`size-2 shrink-0 rounded-full ${dotCls[a.tone]}`} aria-hidden />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm font-semibold">{a.title}</span>
                      <span className="text-xs text-muted">{a.hint}</span>
                    </span>
                    <span className="shrink-0 text-[13px] font-bold text-brand-strong">{a.cta}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Jadwal ujian terdekat"
          action={
            <Link href="/client" className="text-[13px] font-semibold text-brand-strong hover:underline">
              Semua client
            </Link>
          }
        >
          {upcomingRows.length === 0 ? (
            <EmptyState title="Belum ada ujian terjadwal" body="Buat booking untuk client kamu, jadwalnya muncul di sini." />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-2 pr-3 font-semibold">Client</th>
                  <th className="hidden py-2 pr-3 font-semibold sm:table-cell">Layanan</th>
                  <th className="py-2 pr-3 font-semibold">Jadwal</th>
                  <th className="py-2 font-semibold">Pembayaran</th>
                </tr>
              </thead>
              <tbody>
                {upcomingRows.slice(0, 6).map((b) => (
                  <tr key={b.id} className="border-b border-line-soft last:border-0">
                    <td className="py-2.5 pr-3">
                      <Link href={`/client/${b.code}`} className="font-semibold hover:underline">
                        {b.client_name}
                      </Link>
                    </td>
                    <td className="hidden py-2.5 pr-3 sm:table-cell">
                      {b.service_name} · {b.package_label}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3">{formatExamDate(b.exam_at)}</td>
                    <td className="py-2.5">
                      <StatusDot {...paymentLabel(b.payment_status, b.total, b.amount_paid)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
