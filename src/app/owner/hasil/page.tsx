import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { buttonClass, compactInputClass, EmptyState, StatusDot } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { BookingListRow } from "@/lib/database.types";
import { formatExamDate, nowMs, paymentLabel } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { saveResult } from "../actions";

export const metadata: Metadata = { title: "Hasil ujian" };

const statusOptions = [
  ["scheduled", "Terjadwal"],
  ["waiting_result", "Menunggu hasil"],
  ["passed", "Berhasil"],
  ["failed", "Gagal"],
  ["cancelled", "Batal"],
] as const;

export default async function ResultsPage({ searchParams }: PageProps<"/owner/hasil">) {
  await requireRole("owner");
  const sp = await searchParams;
  const view = sp.view === "all" ? "all" : "todo";
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.replace(/[,()*%\\:"]/g, " ").trim().slice(0, 60) ?? "";
  const supabase = await createClient();
  const nowIso = new Date(nowMs()).toISOString();

  let req = supabase.from("booking_list").select("*");
  if (view === "todo") req = req.lt("exam_at", nowIso).in("exam_status", ["scheduled", "waiting_result"]).order("exam_at");
  else req = req.order("exam_at", { ascending: false });
  if (q) req = req.or(`client_name.ilike.*${q}*,code.ilike.*${q}*,reseller_name.ilike.*${q}*`);
  const { data } = await req.limit(100);
  const rows: BookingListRow[] = data ?? [];

  return (
    <>
      <PageHeader eyebrow="Area owner" title="Hasil ujian" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(
          [
            ["todo", "Perlu diisi"],
            ["all", "Semua"],
          ] as const
        ).map(([key, label]) => (
          <Link
            key={key}
            href={`/owner/hasil${key === "all" ? "?view=all" : ""}`}
            aria-current={view === key ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-[13px] font-semibold ${view === key ? "bg-ink text-bg" : "border border-line bg-surface hover:bg-hover"}`}
          >
            {label}
          </Link>
        ))}
        <form action="/owner/hasil" className="ml-auto flex gap-2">
          {view === "all" && <input type="hidden" name="view" value="all" />}
          <input type="search" name="q" defaultValue={q} placeholder="Cari client, kode, reseller" aria-label="Cari" className={`${compactInputClass} h-11 w-64`} />
          <button className={buttonClass.secondary}>Cari</button>
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={view === "todo" ? "Semua hasil sudah diisi" : "Tidak ada booking"} body={view === "todo" ? "Ujian yang sudah lewat dan belum ada hasilnya akan muncul di sini." : undefined} />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((b) => (
            <li key={b.id} className="grid gap-4 rounded-2xl border border-line bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
              <div className="flex flex-col gap-0.5 text-sm">
                <span className="font-semibold">
                  {b.client_name} <span className="font-normal text-muted">· {b.code}</span>
                </span>
                <span className="text-[13px] text-muted">
                  {b.service_name} · {b.package_label} · reseller {b.reseller_name}
                </span>
                <span className="text-[13px] text-muted">Ujian {formatExamDate(b.exam_at)}</span>
                <StatusDot {...paymentLabel(b.payment_status, b.total, b.amount_paid)} />
              </div>
              <ActionForm action={saveResult} submitLabel="Simpan" buttonClassName={buttonClass.small} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={b.id} />
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  Status
                  <select name="exam_status" defaultValue={b.exam_status} className={`${compactInputClass} w-40`}>
                    {statusOptions.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  Skor
                  <input name="score" inputMode="numeric" defaultValue={b.score ?? ""} className={`${compactInputClass} w-20`} />
                </label>
                <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs font-semibold">
                  Link sertifikat
                  <input name="certificate_url" type="url" defaultValue={b.certificate_url ?? ""} placeholder="https://…" className={`${compactInputClass} w-full`} />
                </label>
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
