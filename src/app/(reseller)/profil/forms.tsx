"use client";

import { useActionState, useState } from "react";
import { buttonClass, inputClass } from "@/components/ui";
import { changePassword, updateProfile, type FormState } from "./actions";

const labelClass = "flex flex-col gap-1.5 text-[13px] font-semibold";

function Status({ state }: { state: FormState }) {
  return (
    <span role="status" className={`text-[13px] font-medium ${state.error ? "text-bad" : "text-brand-strong"}`}>
      {state.error ?? state.ok ?? ""}
    </span>
  );
}

type ProfileProps = { displayName: string; whatsapp: string; shopSlug: string; brandColor: string; shopDomain: string };

export function ProfileForm({ displayName, whatsapp, shopSlug, brandColor, shopDomain }: ProfileProps) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfile, {});
  const [slug, setSlug] = useState(shopSlug);
  const [color, setColor] = useState(brandColor);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelClass}>
        Nama toko
        <input name="display_name" required maxLength={60} defaultValue={displayName} className={inputClass} />
        <span className="text-xs font-normal text-muted">Tampil di halaman bayar dan invoice client.</span>
      </label>
      <label className={labelClass}>
        WhatsApp toko
        <input name="whatsapp" inputMode="tel" defaultValue={whatsapp} placeholder="0812…" className={inputClass} />
        <span className="text-xs font-normal text-muted">Client bisa chat kamu dari halaman bayar.</span>
      </label>
      <label className={labelClass}>
        Link toko
        <span className="flex items-center gap-2">
          <input
            name="shop_slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            maxLength={40}
            className={`${inputClass} max-w-48`}
          />
          <span className="text-sm font-normal text-muted">.{shopDomain}</span>
        </span>
      </label>
      <label className={labelClass}>
        Warna toko
        <span className="flex items-center gap-3">
          <input
            type="color"
            name="brand_color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-11 w-14 cursor-pointer rounded-xl border border-field bg-surface p-1"
          />
          <span className="font-mono text-sm font-normal">{color.toUpperCase()}</span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? "Menyimpan…" : "Simpan profil"}
        </button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className={labelClass}>
        Password baru
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className={inputClass} />
      </label>
      <label className={labelClass}>
        Ulangi password baru
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={inputClass} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClass.secondary}>
          {pending ? "Mengganti…" : "Ganti password"}
        </button>
        <Status state={state} />
      </div>
    </form>
  );
}
