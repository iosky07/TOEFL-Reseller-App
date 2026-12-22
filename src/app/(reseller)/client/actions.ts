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

export type QrisState = { error?: string; ok?: boolean };

export async function createQris(_prev: QrisState, formData: FormData): Promise<QrisState> {
  await requireRole("reseller");
  const bookingId = String(formData.get("booking_id") ?? "");
  const choice = String(formData.get("choice") ?? "");
  const custom = Number.parseInt(String(formData.get("custom") ?? "").replace(/\D/g, ""), 10);
  const preset = Number.parseInt(choice, 10);
  const amount = choice === "custom" ? custom : preset;
  if (!Number.isFinite(amount) || amount <= 0) return { error: "Isi nominal yang mau ditagih." };
  if (amount < 1000) return { error: "Nominal minimal Rp 1.000." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_qris", { p_booking_id: bookingId, p_amount: amount });
  if (error) {
    if (error.message.includes("Nominal")) return { error: "Nominal melebihi sisa tagihan." };
    if (error.message.includes("tidak perlu")) return { error: "Booking ini sudah lunas." };
    return { error: "QRIS gagal dibuat. Coba lagi." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
