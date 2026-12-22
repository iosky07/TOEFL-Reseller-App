"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isValidWhatsapp, normalizeWhatsapp } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string };

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("reseller");
  const displayName = String(formData.get("display_name") ?? "").trim();
  const waRaw = String(formData.get("whatsapp") ?? "").trim();
  const slug = String(formData.get("shop_slug") ?? "").trim().toLowerCase();
  const color = String(formData.get("brand_color") ?? "").trim();

  if (!displayName) return { error: "Nama toko wajib diisi." };
  if (displayName.length > 60) return { error: "Nama toko terlalu panjang." };
  const whatsapp = waRaw ? normalizeWhatsapp(waRaw) : null;
  if (whatsapp && !isValidWhatsapp(whatsapp)) return { error: "Nomor WhatsApp belum benar." };
  if (slug && !/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(slug)) {
    return { error: "Link toko hanya boleh huruf kecil, angka dan tanda minus, 1–40 karakter." };
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return { error: "Warna belum benar." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, whatsapp, shop_slug: slug || null, brand_color: color })
    .eq("id", user.id);

  if (error) return { error: error.code === "23505" ? "Link toko ini sudah dipakai reseller lain." : "Gagal menyimpan. Coba lagi." };
  revalidatePath("/", "layout");
  return { ok: "Profil tersimpan ✓" };
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("reseller");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Password minimal 8 karakter." };
  if (password !== confirm) return { error: "Kedua password belum sama." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.code === "same_password" ? "Password baru harus beda dari yang lama." : "Gagal mengganti password. Coba lagi." };
  return { ok: "Password diganti ✓" };
}
