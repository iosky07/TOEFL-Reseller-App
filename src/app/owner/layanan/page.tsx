import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { buttonClass, Card, compactInputClass, EmptyState, inputClass } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDate, formatExamDate, formatRupiah, nowMs } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addCategory, addPromo, addService, addSession, savePackage, togglePromo, toggleService, toggleSession } from "../actions";

export const metadata: Metadata = { title: "Layanan & harga" };

const small = `${inputClass} h-9 text-sm`;
const compact = compactInputClass;
const lbl = "flex flex-col gap-1 text-xs font-semibold";

export default async function CatalogPage() {
  await requireRole("owner");
  const supabase = await createClient();
  const nowIso = new Date(nowMs()).toISOString();

  const [cats, services, packages, sessions, booked, promos, promoUses] = await Promise.all([
    supabase.from("service_categories").select("id, name").order("sort_order"),
    supabase.from("services").select("id, category_id, name, description, terms, is_active").order("sort_order"),
    supabase.from("service_packages").select("id, service_id, label, price, min_down_payment, is_active").order("sort_order"),
    supabase.from("exam_sessions").select("id, service_id, starts_at, capacity, is_active").gte("starts_at", nowIso).order("starts_at"),
    supabase.from("bookings").select("session_id").not("session_id", "is", null).neq("exam_status", "cancelled").gte("exam_at", nowIso).limit(10000),
    supabase.from("promo_codes").select("id, code, discount, service_id, valid_until, max_uses, is_active").order("created_at", { ascending: false }),
    supabase.from("bookings").select("promo_code_id").not("promo_code_id", "is", null).limit(10000),
  ]);

  const seatCount = new Map<string, number>();
  for (const b of booked.data ?? []) if (b.session_id) seatCount.set(b.session_id, (seatCount.get(b.session_id) ?? 0) + 1);
  const useCount = new Map<string, number>();
  for (const b of promoUses.data ?? []) if (b.promo_code_id) useCount.set(b.promo_code_id, (useCount.get(b.promo_code_id) ?? 0) + 1);
  const serviceName = new Map((services.data ?? []).map((s) => [s.id, s.name]));
  const categories = cats.data ?? [];

  return (
    <>
      <PageHeader eyebrow="Area owner" title="Layanan & harga" />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-5">
          {categories.map((c) => {
            const list = (services.data ?? []).filter((s) => s.category_id === c.id);
            if (list.length === 0) return null;
            return (
              <section key={c.id} className="flex flex-col gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wide text-muted">{c.name}</h2>
                {list.map((s) => {
                  const pkgs = (packages.data ?? []).filter((p) => p.service_id === s.id);
                  const ses = (sessions.data ?? []).filter((x) => x.service_id === s.id);
                  return (
                    <details key={s.id} open className="group rounded-2xl border border-line bg-surface p-5">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                        <span className="flex flex-col">
                          <span className="text-base font-bold">{s.name}</span>
                          <span className="text-[13px] text-muted">
                            {pkgs.length} paket · {ses.length} sesi mendatang {s.is_active ? "" : "· nonaktif"}
                          </span>
                        </span>
                        <form action={toggleService.bind(null, s.id, !s.is_active)}>
                          <button className={s.is_active ? buttonClass.small : buttonClass.danger}>{s.is_active ? "Aktif" : "Nonaktif"}</button>
                        </form>
                      </summary>

                      <div className="mt-4 flex flex-col gap-2">
                        <h3 className="text-[13px] font-bold">Paket & harga</h3>
                        {pkgs.map((p) => (
                          <ActionForm key={p.id} action={savePackage} submitLabel="Simpan" buttonClassName={buttonClass.small} className="flex flex-wrap items-end gap-2 rounded-xl bg-bg p-2.5">
                            <input type="hidden" name="id" value={p.id} />
                            <label className={lbl}>
                              Paket
                              <input name="label" defaultValue={p.label} className={`${compact} w-32`} />
                            </label>
                            <label className={lbl}>
                              Harga
                              <input name="price" inputMode="numeric" defaultValue={p.price} className={`${compact} w-28`} />
                            </label>
                            <label className={lbl}>
                              DP minimal
                              <input name="min_down_payment" inputMode="numeric" defaultValue={p.min_down_payment} className={`${compact} w-28`} />
                            </label>
                            <label className="flex h-9 items-center gap-1.5 text-xs font-semibold">
                              <input type="checkbox" name="is_active" defaultChecked={p.is_active} className="accent-[var(--brand)]" /> Aktif
                            </label>
                          </ActionForm>
                        ))}
                        <ActionForm action={savePackage} submitLabel="+ Tambah paket" pendingLabel="Menambah…" buttonClassName={buttonClass.small} className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-field p-2.5" resetOnSuccess>
                          <input type="hidden" name="service_id" value={s.id} />
                          <input type="hidden" name="is_active" value="on" />
                          <label className={lbl}>
                            Paket baru
                            <input name="label" placeholder="mis. 500–549" className={`${compact} w-32`} />
                          </label>
                          <label className={lbl}>
                            Harga
                            <input name="price" inputMode="numeric" className={`${compact} w-28`} />
                          </label>
                          <label className={lbl}>
                            DP minimal
                            <input name="min_down_payment" inputMode="numeric" className={`${compact} w-28`} />
                          </label>
                        </ActionForm>

                        <h3 className="mt-3 text-[13px] font-bold">Sesi ujian mendatang</h3>
                        {ses.length === 0 && <p className="text-[13px] text-muted">Belum ada sesi. Tanpa sesi, reseller mengisi tanggal ujian sendiri.</p>}
                        <ul className="flex flex-wrap gap-2">
                          {ses.map((x) => {
                            const used = seatCount.get(x.id) ?? 0;
                            return (
                              <li key={x.id} className={`flex items-center gap-3 rounded-xl border border-line px-3 py-2 ${x.is_active ? "" : "opacity-60"}`}>
                                <span className="flex flex-col text-[13px]">
                                  <span className="font-semibold">{formatExamDate(x.starts_at)}</span>
                                  <span className="text-xs text-muted">
                                    {used} / {x.capacity} kursi {x.is_active ? "" : "· ditutup"}
                                  </span>
                                </span>
                                <form action={toggleSession.bind(null, x.id, !x.is_active)}>
                                  <button className="text-xs font-semibold text-brand-strong hover:underline">{x.is_active ? "Tutup" : "Buka"}</button>
                                </form>
                              </li>
                            );
                          })}
                        </ul>
                        <ActionForm action={addSession} submitLabel="+ Tambah sesi" pendingLabel="Menambah…" buttonClassName={buttonClass.small} className="flex flex-wrap items-end gap-2" resetOnSuccess>
                          <input type="hidden" name="service_id" value={s.id} />
                          <label className={lbl}>
                            Tanggal & jam (WIB)
                            <input type="datetime-local" name="starts_at" required className={`${compact} w-56`} />
                          </label>
                          <label className={lbl}>
                            Kuota
                            <input name="capacity" inputMode="numeric" required defaultValue={10} className={`${compact} w-20`} />
                          </label>
                        </ActionForm>
                      </div>
                    </details>
                  );
                })}
              </section>
            );
          })}
          {(services.data ?? []).length === 0 && <EmptyState title="Belum ada layanan" body="Tambahkan layanan pertama di samping." />}
        </div>

        <div className="flex flex-col gap-4 xl:sticky xl:top-6">
          <Card title="Tambah layanan">
            <ActionForm action={addService} submitLabel="Tambah layanan" pendingLabel="Menambah…" buttonClassName={buttonClass.primary} className="flex flex-col gap-3" resetOnSuccess>
              <label className={lbl}>
                Kategori
                <select name="category_id" required className={small}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={lbl}>
                Nama layanan
                <input name="name" required className={small} />
              </label>
              <label className={lbl}>
                Keterangan
                <input name="description" className={small} />
              </label>
              <label className={lbl}>
                Syarat (satu per baris)
                <textarea name="terms" rows={3} className={`${inputClass} h-auto py-2 text-sm`} />
              </label>
            </ActionForm>
          </Card>

          <Card title="Kode promo">
            <ul className="mb-4 flex flex-col gap-2">
              {(promos.data ?? []).map((p) => {
                const used = useCount.get(p.id) ?? 0;
                const expired = p.valid_until && p.valid_until < nowIso;
                return (
                  <li key={p.id} className={`flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2 ${p.is_active && !expired ? "" : "opacity-60"}`}>
                    <span className="flex min-w-0 flex-col text-[13px]">
                      <span className="font-mono font-semibold">{p.code}</span>
                      <span className="text-xs text-muted">
                        − {formatRupiah(p.discount)} · {p.service_id ? serviceName.get(p.service_id) : "semua layanan"} · dipakai {used}
                        {p.max_uses ? `/${p.max_uses}` : ""}
                        {p.valid_until ? ` · s/d ${formatDate(p.valid_until)}` : ""}
                      </span>
                    </span>
                    <form action={togglePromo.bind(null, p.id, !p.is_active)}>
                      <button className="text-xs font-semibold text-brand-strong hover:underline">{p.is_active ? "Matikan" : "Aktifkan"}</button>
                    </form>
                  </li>
                );
              })}
            </ul>
            <ActionForm action={addPromo} submitLabel="Tambah promo" pendingLabel="Menambah…" buttonClassName={buttonClass.secondary} className="flex flex-col gap-3" resetOnSuccess>
              <div className="grid grid-cols-2 gap-2">
                <label className={lbl}>
                  Kode
                  <input name="code" required className={`${small} uppercase`} />
                </label>
                <label className={lbl}>
                  Potongan (Rp)
                  <input name="discount" required inputMode="numeric" className={small} />
                </label>
              </div>
              <label className={lbl}>
                Untuk layanan
                <select name="service_id" className={small}>
                  <option value="">Semua layanan</option>
                  {(services.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className={lbl}>
                  Berlaku sampai
                  <input type="date" name="valid_until" className={small} />
                </label>
                <label className={lbl}>
                  Maks. dipakai
                  <input name="max_uses" inputMode="numeric" placeholder="tanpa batas" className={small} />
                </label>
              </div>
            </ActionForm>
          </Card>

          <Card title="Tambah kategori">
            <ActionForm action={addCategory} submitLabel="Tambah" pendingLabel="Menambah…" buttonClassName={buttonClass.secondary} className="flex flex-col gap-3" resetOnSuccess>
              <input name="name" required aria-label="Nama kategori" placeholder="mis. IELTS" className={small} />
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
