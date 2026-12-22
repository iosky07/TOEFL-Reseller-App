"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { CopyButton } from "@/components/copy-button";
import { buttonClass, inputClass } from "@/components/ui";
import type { PaymentPlan } from "@/lib/database.types";
import { formatExamDate, formatRupiah, formatWhatsapp } from "@/lib/format";
import { checkPromo, clearDraft, getSessions, saveDraft, submitBookings } from "./actions";
import type { CatalogCategory, CatalogService, CreatedBooking, Draft, Entry, SavedClient, Session } from "./types";

type Props = {
  categories: CatalogCategory[];
  services: CatalogService[];
  clients: SavedClient[];
  draft: Draft | null;
};

type Step = 1 | 2 | 3;

const blankEntry = (serviceId = "", packageId = ""): Entry => ({
  key: Math.random().toString(36).slice(2),
  serviceId,
  packageId,
  clientId: "",
  name: "",
  whatsapp: "",
  institution: "",
  sessionId: "",
  examAt: "",
  promoCode: "",
  promoId: "",
  promoDiscount: 0,
});

const labelClass = "flex flex-col gap-1.5 text-[13px] font-semibold";

export function BookingForm({ categories, services, clients, draft }: Props) {
  const [entries, setEntries] = useState<Entry[]>(() => draft?.entries ?? [blankEntry()]);
  const [plan, setPlan] = useState<PaymentPlan>(draft?.plan ?? "down_payment");
  const [step, setStep] = useState<Step>(() => (draft?.entries.some((e) => e.packageId) ? 2 : 1));
  const [active, setActive] = useState(0);
  const [category, setCategory] = useState(() => {
    const first = draft?.entries[0]?.serviceId;
    return services.find((s) => s.id === first)?.category_id ?? categories[0]?.id ?? "";
  });
  const [sessions, setSessions] = useState<Record<string, Session[]>>({});
  const [customDate, setCustomDate] = useState<Record<string, boolean>>({});
  const [promoMsg, setPromoMsg] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(draft ? "saved" : "idle");
  const [created, setCreated] = useState<CreatedBooking[] | null>(null);
  const [restored, setRestored] = useState(Boolean(draft));
  const [submitting, startSubmit] = useTransition();
  const firstRender = useRef(true);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittedRef = useRef(false);

  const serviceById = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const pkgOf = (e: Entry) => serviceById.get(e.serviceId)?.packages.find((p) => p.id === e.packageId);
  const current = entries[active] ?? entries[0];

  // Load the session list for every service in use.
  const serviceIds = useMemo(() => [...new Set(entries.map((e) => e.serviceId).filter(Boolean))], [entries]);
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const id of serviceIds) {
      if (requested.current.has(id)) continue;
      requested.current.add(id);
      getSessions(id).then((list) => setSessions((s) => ({ ...s, [id]: list })));
    }
  }, [serviceIds]);

  // Autosave the draft a moment after each change.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (created) return;
    const hasContent = entries.some((e) => e.packageId || e.name || e.whatsapp);
    if (!hasContent) return;
    const t = setTimeout(() => {
      if (submittedRef.current) return;
      setSaveState("saving");
      saveDraft({ entries, plan }).then((r) => setSaveState(r.ok ? "saved" : "idle"));
    }, 1200);
    saveTimer.current = t;
    return () => clearTimeout(t);
  }, [entries, plan, created]);

  function update(index: number, patch: Partial<Entry>) {
    setEntries((list) => list.map((e, i) => (i === index ? { ...e, ...patch } : e)));
    setError("");
  }

  function choosePackage(serviceId: string, packageId: string) {
    const e = entries[active];
    const changedService = e.serviceId !== serviceId;
    update(active, {
      serviceId,
      packageId,
      ...(changedService ? { sessionId: "", promoCode: "", promoId: "", promoDiscount: 0 } : {}),
      ...(e.packageId !== packageId ? { promoId: "", promoDiscount: 0 } : {}),
    });
  }

  function addEntry() {
    const last = entries[entries.length - 1];
    setEntries((list) => [...list, blankEntry(last?.serviceId, last?.packageId)]);
    setActive(entries.length);
    setStep(2);
  }

  function duplicate(index: number) {
    const src = entries[index];
    const copy = { ...blankEntry(src.serviceId, src.packageId), sessionId: src.sessionId, examAt: src.examAt, institution: src.institution };
    setEntries((list) => [...list.slice(0, index + 1), copy, ...list.slice(index + 1)]);
    setActive(index + 1);
  }

  function remove(index: number) {
    setEntries((list) => list.filter((_, i) => i !== index));
    setActive((a) => Math.max(0, a >= index ? a - 1 : a));
  }

  function pickSavedClient(index: number, clientId: string) {
    const c = clients.find((x) => x.id === clientId);
    if (!c) return update(index, { clientId: "" });
    update(index, { clientId: c.id, name: c.name, whatsapp: c.whatsapp, institution: c.institution });
  }

  async function applyPromo(index: number) {
    const e = entries[index];
    if (!e.promoCode.trim()) return;
    setPromoMsg((m) => ({ ...m, [e.key]: "Mengecek…" }));
    const r = await checkPromo(e.promoCode, e.packageId);
    if (r.id) {
      update(index, { promoId: r.id, promoDiscount: r.discount ?? 0, promoCode: e.promoCode.trim().toUpperCase() });
      setPromoMsg((m) => ({ ...m, [e.key]: "" }));
    } else {
      update(index, { promoId: "", promoDiscount: 0 });
      setPromoMsg((m) => ({ ...m, [e.key]: r.error ?? "Kode promo tidak berlaku." }));
    }
  }

  function validate(): number | null {
    for (const [i, e] of entries.entries()) {
      const label = `Client ${i + 1}`;
      if (!e.packageId) return fail(i, `${label}: pilih layanan dan paket.`);
      if (!e.clientId && !e.name.trim()) return fail(i, `${label}: isi nama client.`);
      if (!e.clientId && e.whatsapp.replace(/\D/g, "").length < 8) return fail(i, `${label}: nomor WhatsApp belum benar.`);
      if (!e.sessionId && !e.examAt) return fail(i, `${label}: pilih jadwal ujian.`);
    }
    return null;
    function fail(i: number, msg: string) {
      setError(msg);
      setActive(i);
      return i;
    }
  }

  function next() {
    if (step === 1) {
      if (!current.packageId) return setError("Pilih paket dulu.");
      setStep(2);
      return;
    }
    if (step === 2) {
      if (validate() === null) setStep(3);
      return;
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    submittedRef.current = true;
    startSubmit(async () => {
      const r = await submitBookings(entries, plan);
      submittedRef.current = Boolean(r.created);
      if (r.created) {
        setCreated(r.created);
        setSaveState("idle");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setError(r.error ?? "Booking gagal dibuat.");
        if (r.entryIndex != null) {
          setActive(r.entryIndex);
          setStep(2);
        }
      }
    });
  }

  function startOver() {
    setEntries([blankEntry()]);
    setPlan("down_payment");
    setStep(1);
    setActive(0);
    setRestored(false);
    setCreated(null);
    setError("");
    setSaveState("idle");
    submittedRef.current = false;
    clearDraft();
  }

  const lines = entries.map((e) => {
    const p = pkgOf(e);
    const price = p?.price ?? 0;
    const discount = Math.min(e.promoDiscount, price);
    return { e, p, s: serviceById.get(e.serviceId), price, discount, total: price - discount, dp: Math.min(p?.min_down_payment ?? 0, price - discount) };
  });
  const grandTotal = lines.reduce((sum, l) => sum + l.total, 0);
  const grandDp = lines.reduce((sum, l) => sum + l.dp, 0);

  if (created) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <section className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm font-semibold text-brand-strong">Booking berhasil dibuat ✓</p>
          <h2 className="mt-1 text-xl font-extrabold">Kirim link pembayaran ke tiap client</h2>
          <p className="mt-1 text-sm text-muted">Client membuka link untuk melihat invoice dan membayar. Status jadi Lunas otomatis setelah dibayar.</p>
        </section>
        <ul className="flex flex-col gap-2">
          {created.map((b) => (
            <li key={b.code} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-col">
                <span className="font-semibold">{b.client_name}</span>
                <span className="text-[13px] text-muted">
                  {b.code} · {formatRupiah(b.total)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={b.waUrl} target="_blank" rel="noreferrer" className={buttonClass.small}>
                  Kirim WA
                </a>
                <CopyButton text={b.url} className={buttonClass.small} />
                <Link href={`/client/${b.code}`} className={buttonClass.small}>
                  Detail
                </Link>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <button type="button" onClick={startOver} className={buttonClass.primary}>
            + Booking lagi
          </button>
          <Link href="/client" className={buttonClass.secondary}>
            Lihat semua client
          </Link>
        </div>
      </div>
    );
  }

  const stepNames = ["Pilih layanan", "Data client & jadwal", "Cek & kirim"];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex flex-wrap gap-2" aria-label="Langkah">
          {stepNames.map((name, i) => {
            const n = (i + 1) as Step;
            const done = n < step;
            const on = n === step;
            return (
              <li key={name}>
                <button
                  type="button"
                  disabled={n > step}
                  onClick={() => setStep(n)}
                  aria-current={on ? "step" : undefined}
                  className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold ${
                    on ? "bg-ink text-bg" : "border border-line bg-surface text-ink"
                  } disabled:opacity-60`}
                >
                  <span
                    className={`flex size-5 items-center justify-center rounded-full text-[11px] ${
                      done ? "bg-brand text-on-brand" : on ? "bg-bg text-ink" : "bg-hover"
                    }`}
                  >
                    {done ? "✓" : n}
                  </span>
                  {name}
                </button>
              </li>
            );
          })}
        </ol>
        <span className="flex items-center gap-3 text-[13px] text-muted" role="status">
          {saveState === "saving" ? "Menyimpan draft…" : saveState === "saved" ? "✓ Draft tersimpan otomatis" : ""}
          {restored && (
            <button type="button" onClick={startOver} className="font-semibold text-brand-strong hover:underline">
              Mulai dari awal
            </button>
          )}
        </span>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          {step === 1 && (
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-brand-strong">
                Client {active + 1} · pilih layanan
              </p>
              <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Kategori">
                {categories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={category === c.id}
                    onClick={() => setCategory(c.id)}
                    className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
                      category === c.id ? "bg-brand text-on-brand" : "border border-line bg-surface hover:bg-hover"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-3">
                {services
                  .filter((s) => s.category_id === category)
                  .map((s) => (
                    <fieldset key={s.id} className="rounded-xl border border-line p-4">
                      <legend className="px-1 text-[15px] font-bold">{s.name}</legend>
                      {s.description && <p className="mb-2 text-[13px] text-muted">{s.description}</p>}
                      {s.terms.length > 0 && (
                        <ul className="mb-3 list-disc pl-5 text-[13px] text-muted">
                          {s.terms.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      )}
                      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {s.packages.map((p) => {
                          const on = current.packageId === p.id;
                          return (
                            <label
                              key={p.id}
                              className={`flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3 ${
                                on ? "border-brand bg-brand-soft" : "border-line hover:bg-hover"
                              }`}
                            >
                              <input
                                type="radio"
                                name="package"
                                className="sr-only"
                                checked={on}
                                onChange={() => choosePackage(s.id, p.id)}
                              />
                              <span className="text-sm font-bold">{p.label}</span>
                              <span className="text-[13px]">{formatRupiah(p.price)}</span>
                              {p.min_down_payment > 0 && (
                                <span className="text-xs text-muted">DP minimal {formatRupiah(p.min_down_payment)}</span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  ))}
              </div>
            </section>
          )}

          {step === 2 &&
            lines.map(({ e, p, s }, i) => {
              const open = i === active;
              const list = (e.serviceId ? (sessions[e.serviceId] ?? "loading") : undefined) as Session[] | "loading" | undefined;
              const showCustom = customDate[e.key] || (Array.isArray(list) && list.length === 0) || (!!e.examAt && !e.sessionId);
              return (
                <section key={e.key} className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col">
                      <span className="text-xs font-bold uppercase tracking-wide text-brand-strong">Client {i + 1}</span>
                      <span className="font-bold">
                        {open ? (s ? `${s.name} · ${p?.label}` : "Belum pilih layanan") : `${e.name || "Tanpa nama"} · ${s?.name ?? ""} ${p?.label ?? ""}`}
                      </span>
                      <span className="text-[13px] text-muted">
                        {open
                          ? p && `${formatRupiah(p.price)}${p.min_down_payment ? ` · DP minimal ${formatRupiah(p.min_down_payment)}` : ""}`
                          : scheduleText(e, list)}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      {open ? (
                        <>
                          <button
                            type="button"
                            className={buttonClass.small}
                            onClick={() => {
                              setCategory(s?.category_id ?? category);
                              setStep(1);
                            }}
                          >
                            Ganti layanan
                          </button>
                          <button type="button" className={buttonClass.small} onClick={() => duplicate(i)}>
                            Duplikat
                          </button>
                          {entries.length > 1 && (
                            <button type="button" className={buttonClass.danger} onClick={() => remove(i)}>
                              Hapus
                            </button>
                          )}
                        </>
                      ) : (
                        <button type="button" className={buttonClass.small} onClick={() => setActive(i)}>
                          Ubah
                        </button>
                      )}
                    </div>
                  </div>

                  {open && (
                    <div className="mt-4 flex flex-col gap-4">
                      {clients.length > 0 && (
                        <label className={labelClass}>
                          Pilih dari client lama
                          <select
                            value={e.clientId}
                            onChange={(ev) => pickSavedClient(i, ev.target.value)}
                            className={inputClass}
                          >
                            <option value="">Client baru</option>
                            {clients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} · {formatWhatsapp(c.whatsapp)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className={labelClass}>
                          Nama client
                          <input
                            value={e.name}
                            disabled={!!e.clientId}
                            onChange={(ev) => update(i, { name: ev.target.value })}
                            autoComplete="off"
                            className={inputClass}
                          />
                        </label>
                        <label className={labelClass}>
                          WhatsApp client
                          <input
                            value={e.clientId ? formatWhatsapp(e.whatsapp) : e.whatsapp}
                            disabled={!!e.clientId}
                            onChange={(ev) => update(i, { whatsapp: ev.target.value })}
                            inputMode="tel"
                            placeholder="0812…"
                            autoComplete="off"
                            className={inputClass}
                          />
                        </label>
                        <label className={labelClass}>
                          Lembaga
                          <input
                            value={e.institution}
                            onChange={(ev) => update(i, { institution: ev.target.value })}
                            className={inputClass}
                          />
                        </label>
                      </div>

                      <fieldset className="flex flex-col gap-2">
                        <legend className="mb-1.5 text-[13px] font-semibold">
                          Pilih jadwal <span className="font-normal text-muted">· sisa kuota per sesi</span>
                        </legend>
                        {list === "loading" && <p className="text-[13px] text-muted">Memuat jadwal…</p>}
                        {Array.isArray(list) && list.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {list.map((ses) => {
                              const on = e.sessionId === ses.id;
                              const full = ses.left <= 0;
                              return (
                                <button
                                  key={ses.id}
                                  type="button"
                                  disabled={full}
                                  aria-pressed={on}
                                  onClick={() => {
                                    update(i, { sessionId: ses.id, examAt: "" });
                                    setCustomDate((c) => ({ ...c, [e.key]: false }));
                                  }}
                                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left ${
                                    on ? "border-brand bg-brand-soft" : "border-line hover:bg-hover"
                                  } disabled:cursor-not-allowed disabled:opacity-50`}
                                >
                                  <span className="text-[13px] font-semibold">{formatExamDate(ses.starts_at)}</span>
                                  <span className="text-xs text-muted">{full ? "Penuh" : `${ses.left} kursi`}</span>
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              aria-pressed={showCustom}
                              onClick={() => {
                                update(i, { sessionId: "" });
                                setCustomDate((c) => ({ ...c, [e.key]: true }));
                              }}
                              className={`rounded-xl border px-3 py-2 text-[13px] font-semibold ${
                                showCustom ? "border-brand bg-brand-soft" : "border-line hover:bg-hover"
                              }`}
                            >
                              Tanggal lain…
                            </button>
                          </div>
                        )}
                        {showCustom && (
                          <label className="flex max-w-xs flex-col gap-1.5 text-[13px]">
                            <span className="text-muted">Tanggal & jam ujian (WIB)</span>
                            <input
                              type="datetime-local"
                              value={e.examAt}
                              onChange={(ev) => update(i, { examAt: ev.target.value, sessionId: "" })}
                              className={inputClass}
                            />
                          </label>
                        )}
                      </fieldset>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor={`promo-${e.key}`} className="text-[13px] font-semibold">
                          Kode promo <span className="font-normal text-muted">(opsional)</span>
                        </label>
                        <div className="flex max-w-md gap-2">
                          <input
                            id={`promo-${e.key}`}
                            value={e.promoCode}
                            onChange={(ev) => update(i, { promoCode: ev.target.value, promoId: "", promoDiscount: 0 })}
                            onKeyDown={(ev) => {
                              if (ev.key === "Enter") {
                                ev.preventDefault();
                                applyPromo(i);
                              }
                            }}
                            className={`${inputClass} uppercase`}
                          />
                          {e.promoId ? (
                            <span className="flex shrink-0 items-center rounded-xl bg-brand-soft px-3 text-[13px] font-semibold text-brand-strong">
                              − {formatRupiah(e.promoDiscount)}
                            </span>
                          ) : (
                            <button type="button" onClick={() => applyPromo(i)} className={buttonClass.secondary}>
                              Pakai
                            </button>
                          )}
                        </div>
                        {promoMsg[e.key] && <p className="text-[13px] text-bad">{promoMsg[e.key]}</p>}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

          {step === 2 && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={addEntry} className={`${buttonClass.secondary} border-dashed border-brand text-brand-strong`}>
                + Tambah client
              </button>
            </div>
          )}

          {step === 3 && (
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <h2 className="mb-3 text-base font-bold">Cek sebelum dikirim</h2>
              <ul className="flex flex-col divide-y divide-line-soft">
                {lines.map(({ e, p, s, total, discount }, i) => (
                  <li key={e.key} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="flex flex-col">
                      <span className="font-semibold">
                        {i + 1}. {e.name} <span className="font-normal text-muted">· {formatWhatsapp(e.whatsapp.replace(/\D/g, "").replace(/^0/, "62"))}</span>
                      </span>
                      <span className="text-[13px] text-muted">
                        {s?.name} · {p?.label}
                      </span>
                      <span className="text-[13px] text-muted">{scheduleText(e, sessions[e.serviceId])}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">{formatRupiah(total)}</div>
                      {discount > 0 && <div className="text-xs text-brand-strong">promo {e.promoCode} − {formatRupiah(discount)}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 lg:sticky lg:top-6">
          <h2 className="text-base font-bold">Ringkasan</h2>
          <ul className="flex flex-col gap-2 text-[13px]">
            {lines.map(({ e, p, s, price, discount }, i) => (
              <li key={e.key} className="flex flex-col gap-1">
                <span className="flex justify-between gap-3">
                  <span className="truncate">
                    {e.name || `Client ${i + 1}`} · {s ? `${s.name} ${p?.label ?? ""}` : "belum pilih"}
                  </span>
                  <span className="shrink-0">{formatRupiah(price)}</span>
                </span>
                {discount > 0 && (
                  <span className="flex justify-between gap-3 text-brand-strong">
                    <span>Promo {e.promoCode}</span>
                    <span>− {formatRupiah(discount)}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="flex justify-between border-t border-line pt-3 font-bold">
            <span>Total</span>
            <span>{formatRupiah(grandTotal)}</span>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-semibold">Client bayar</legend>
            {(
              [
                ["down_payment", "DP dulu, lunas setelah ujian", grandDp > 0 ? `DP minimal ${formatRupiah(grandDp)}` : ""],
                ["full", "Lunas di awal", ""],
              ] as const
            ).map(([value, label, hint]) => (
              <label
                key={value}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] ${
                  plan === value ? "border-brand ring-2 ring-brand-soft" : "border-line"
                }`}
              >
                <input type="radio" name="plan" checked={plan === value} onChange={() => setPlan(value)} className="mt-0.5 accent-[var(--brand)]" />
                <span className="flex flex-col">
                  <span className="font-semibold">{label}</span>
                  {hint && <span className="text-xs text-muted">{hint}</span>}
                </span>
              </label>
            ))}
          </fieldset>

          <p className="text-xs text-muted">Setelah dibuat, tiap client mendapat link pembayaran dan invoice yang bisa kamu kirim lewat WhatsApp.</p>

          {error && (
            <p role="alert" className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-[13px] font-medium text-warn">
              {error}
            </p>
          )}

          <button type="button" onClick={next} disabled={submitting} className={`${buttonClass.primary} w-full`}>
            {step === 1 ? "Lanjut isi data client" : step === 2 ? "Lanjut ke cek & kirim" : submitting ? "Membuat booking…" : `Buat ${entries.length} booking`}
          </button>
        </aside>
      </div>
    </div>
  );
}

function scheduleText(e: Entry, list: Session[] | "loading" | undefined) {
  if (e.sessionId && Array.isArray(list)) {
    const s = list.find((x) => x.id === e.sessionId);
    if (s) return formatExamDate(s.starts_at);
  }
  if (e.examAt) return formatExamDate(`${e.examAt}:00+07:00`);
  return "Jadwal belum dipilih";
}
