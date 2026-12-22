"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isValidWhatsapp, normalizeWhatsapp } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type ClientFormState = { error?: string; ok?: boolean };

export async function updateClient(_prev: ClientFormState, formData: FormData): Promise<ClientFormState> {
  const user = await requireRole("reseller");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const whatsapp = normalizeWhatsapp(String(formData.get("whatsapp") ?? ""));
  const institution = String(formData.get("institution") ?? "").trim();

  if (!name) return { error: "Nama client wajib diisi." };
  if (name.length > 80) return { error: "Nama terlalu panjang." };
  if (!isValidWhatsapp(whatsapp)) return { error: "Nomor WhatsApp belum benar." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ name, whatsapp, institution: institution.slice(0, 80) })
    .eq("id", id)
    .eq("reseller_id", user.id);

  if (error) {
    return { error: error.code === "23505" ? "Nomor WhatsApp ini sudah dipakai client lain." : "Gagal menyimpan. Coba lagi." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
