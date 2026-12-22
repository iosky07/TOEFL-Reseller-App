import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { buttonClass, Card, EmptyState, inputClass, StatusDot } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { currentMonth, formatDate, formatRupiah, formatWhatsapp, monthRange, remaining } from "@/lib/format";
import { hasAdminKey } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createReseller, setResellerActive } from "../actions";

export const metadata: Metadata = { title: "Reseller" };

const SHOP_DOMAIN = process.env.NEXT_PUBLIC_SHOP_DOMAIN ?? "domainname.com";
const lbl = "flex flex-col gap-1.5 text-[13px] font-semibold";

export default async function ResellersPage() {
  await requireRole("owner");
  const supabase = await createClient();
  const { from, to } = monthRange(currentMonth());

  const [profiles, bookings] = await Promise.all([
    supabase.from("profiles").select("id, display_name, shop_slug, whatsapp, is_active, created_at").eq("role", "reseller").order("display_name"),
    supabase.from("bookings").select("reseller_id, total, amount_paid, exam_at, exam_status").neq("exam_status", "cancelled").limit(20000),
  ]);

  const stats = new Map<string, { month: number; outstanding: number; all: number }>();
  for (const b of bookings.data ?? []) {
    const s = stats.get(b.reseller_id) ?? { month: 0, outstanding: 0, all: 0 };
    s.all += 1;
    if (b.exam_at >= from && b.exam_at < to) s.month += 1;
    s.outstanding += remaining(b.total, b.amount_paid);
    stats.set(b.reseller_id, s);
  }
  const rows = profiles.data ?? [];
  const canCreate = hasAdminKey();

  return (
    <>
      <PageHeader eyebrow={`${rows.length} reseller`} title="Reseller" />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          {rows.length === 0 ? (
            <EmptyState title="Belum ada reseller" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2 pr-3 font-semibold">Reseller</th>
                    <th className="py-2 pr-3 text-right font-semibold">Booking bulan ini</th>
                    <th className="py-2 pr-3 text-right font-semibold">Total booking</th>
                    <th className="py-2 pr-3 text-right font-semibold">Belum lunas</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2">
                      <span className="sr-only">Aksi</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const s = stats.get(r.id) ?? { month: 0, outstanding: 0, all: 0 };
                    return (
                      <tr key={r.id} className="border-b border-line-soft last:border-0">
                        <td className="py-2.5 pr-3">
                          <span className="font-semibold">{r.display_name || "Tanpa nama"}</span>
                          <div className="text-xs text-muted">
                            {r.shop_slug ? `${r.shop_slug}.${SHOP_DOMAIN}` : "Link toko belum diatur"}
                            {r.whatsapp ? ` · ${formatWhatsapp(r.whatsapp)}` : ""} · sejak {formatDate(r.created_at)}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-right">{s.month}</td>
                        <td className="py-2.5 pr-3 text-right">{s.all}</td>
                        <td className="whitespace-nowrap py-2.5 pr-3 text-right">{formatRupiah(s.outstanding)}</td>
                        <td className="py-2.5 pr-3">
                          <StatusDot text={r.is_active ? "Aktif" : "Nonaktif"} tone={r.is_active ? "brand" : "muted"} />
                        </td>
                        <td className="py-2.5 text-right">
                          <form action={setResellerActive.bind(null, r.id, !r.is_active)}>
                            <button className={`${r.is_active ? buttonClass.danger : buttonClass.small} whitespace-nowrap`}>{r.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
                          </form>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Tambah reseller">
          {canCreate ? (
            <ActionForm action={createReseller} submitLabel="Buat akun" pendingLabel="Membuat…" buttonClassName={buttonClass.primary} className="flex flex-col gap-3" resetOnSuccess>
              <label className={lbl}>
                Nama reseller / toko
                <input name="display_name" required className={inputClass} />
              </label>
              <label className={lbl}>
                Email
                <input name="email" type="email" required autoComplete="off" className={inputClass} />
              </label>
              <label className={lbl}>
                Password awal
                <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
                <span className="text-xs font-normal text-muted">Berikan ke reseller, lalu minta mereka menggantinya di Profil & toko.</span>
              </label>
            </ActionForm>
          ) : (
            <div className="flex flex-col gap-2 text-[13px] text-muted">
              <p>Untuk membuat akun dari sini, server butuh kunci rahasia Supabase (SUPABASE_SECRET_KEY). Sampai itu diatur, buat akun lewat Supabase:</p>
              <ol className="list-decimal pl-5">
                <li>Buka Authentication → Users → Add user.</li>
                <li>Isi email dan password, centang auto confirm.</li>
                <li>Akun baru otomatis jadi reseller dan muncul di daftar ini.</li>
              </ol>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
