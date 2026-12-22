"use client";

import { useActionState, useState } from "react";
import { buttonClass, inputClass } from "@/components/ui";
import { formatRupiah } from "@/lib/format";
import { createQris, type QrisState } from "../actions";

type Option = { value: number; label: string };

export function QrisForm({ bookingId, options, due, hasActive }: { bookingId: string; options: Option[]; due: number; hasActive: boolean }) {
  const [state, action, pending] = useActionState<QrisState, FormData>(createQris, {});
  const [choice, setChoice] = useState(String(options[0]?.value ?? "custom"));

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="booking_id" value={bookingId} />
      <span className="text-[13px] font-semibold">Tagih</span>
      {options.map((o) => (
        <label
          key={o.value}
          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] ${
            choice === String(o.value) ? "border-brand ring-2 ring-brand-soft" : "border-line"
          }`}
        >
          <input type="radio" name="choice" value={o.value} checked={choice === String(o.value)} onChange={() => setChoice(String(o.value))} className="accent-[var(--brand)]" />
          {o.label} · {formatRupiah(o.value)}
        </label>
      ))}
      <label
        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] ${
          choice === "custom" ? "border-brand ring-2 ring-brand-soft" : "border-line"
        }`}
      >
        <input type="radio" name="choice" value="custom" checked={choice === "custom"} onChange={() => setChoice("custom")} className="accent-[var(--brand)]" />
        Nominal lain
      </label>
      {choice === "custom" && (
        <input name="custom" inputMode="numeric" placeholder={`Maks. ${formatRupiah(due)}`} aria-label="Nominal lain" className={inputClass} />
      )}
      <p className="text-xs text-muted">
        QRIS berlaku 24 jam dengan nominal terkunci. Begitu client bayar, status otomatis jadi Lunas.
        {hasActive && " Membuat QRIS baru akan mematikan QRIS yang masih aktif."}
      </p>
      {state.error && <p className="text-[13px] font-medium text-bad">{state.error}</p>}
      <button type="submit" disabled={pending} className={buttonClass.primary}>
        {pending ? "Membuat QRIS…" : hasActive ? "Buat QRIS baru" : "Buat QRIS"}
      </button>
    </form>
  );
}
