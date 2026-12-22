"use client";

import { useActionState } from "react";
import { buttonClass, inputClass } from "@/components/ui";
import { updateClient, type ClientFormState } from "../actions";

type Props = { id: string; name: string; whatsapp: string; institution: string };

export function ClientForm({ id, name, whatsapp, institution }: Props) {
  const [state, action, pending] = useActionState<ClientFormState, FormData>(updateClient, {});

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Nama client
        <input name="name" required defaultValue={name} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        WhatsApp
        <input name="whatsapp" required inputMode="tel" defaultValue={whatsapp} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
        Lembaga
        <input name="institution" defaultValue={institution} className={inputClass} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.secondary}>
          {pending ? "Menyimpan…" : "Simpan data client"}
        </button>
        <span role="status" className={`text-[13px] font-medium ${state.error ? "text-bad" : "text-brand-strong"}`}>
          {state.error ?? (state.ok ? "Tersimpan ✓" : "")}
        </span>
      </div>
    </form>
  );
}
