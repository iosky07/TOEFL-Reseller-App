"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import type { BookingListRow, PaymentPlan } from "@/lib/database.types";
import { isValidWhatsapp, jakartaInputToIso, normalizeWhatsapp, paymentMessage, waLink } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { appOrigin, payPath } from "@/lib/url";
import type { Draft, Entry, Session, SubmitResult } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getSessions(serviceId: string): Promise<Session[]> {
  await requireRole("reseller");
  if (!UUID.test(serviceId)) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("session_availability", { p_service_id: serviceId });
  return (data ?? []).map((s) => ({ id: s.id, starts_at: s.starts_at, left: Math.max(s.capacity - s.booked, 0) }));
}

export async function checkPromo(code: string, packageId: string): Promise<{ id?: string; discount?: number; error?: string }> {
  await requireRole("reseller");
  const clean = code.trim().toUpperCase();
  if (!clean || clean.length > 40 || !UUID.test(packageId)) return { error: "Kode promo tidak berlaku." };
  const supabase = await createClient();
  const { data } = await supabase.rpc("check_promo", { p_code: clean, p_package_id: packageId });
  const promo = data?.[0];
  return promo ? { id: promo.id, discount: promo.discount } : { error: "Kode promo tidak berlaku." };
}

export async function saveDraft(draft: Draft): Promise<{ ok: boolean }> {
  const user = await requireRole("reseller");
  const supabase = await createClient();
  const entries = Array.isArray(draft.entries) ? draft.entries.slice(0, 20) : [];
  const { error } = await supabase
    .from("booking_drafts")
    .upsert({ reseller_id: user.id, data: { entries, plan: draft.plan === "full" ? "full" : "down_payment" } });
  return { ok: !error };
}

export async function clearDraft(): Promise<void> {
  const user = await requireRole("reseller");
  const supabase = await createClient();
  await supabase.from("booking_drafts").delete().eq("reseller_id", user.id);
}

function friendlyError(message: string) {
  if (message.includes("penuh")) return "Salah satu jadwal sudah penuh. Pilih jadwal lain.";
  if (message.includes("Jadwal ini tidak tersedia")) return "Salah satu jadwal sudah tidak tersedia. Pilih jadwal lain.";
  if (message.includes("promo")) return "Salah satu kode promo sudah tidak berlaku.";
  if (message.includes("Paket")) return "Salah satu paket sudah tidak tersedia. Pilih paket lain.";
  return "Booking gagal dibuat. Coba lagi.";
}

export async function submitBookings(entries: Entry[], plan: PaymentPlan): Promise<SubmitResult> {
  const user = await requireRole("reseller");
  if (!Array.isArray(entries) || entries.length === 0) return { error: "Tambahkan minimal 1 client." };
  if (entries.length > 20) return { error: "Maksimal 20 client sekali booking." };

  const items: Record<string, string>[] = [];
  for (const [i, e] of entries.entries()) {
    const n = `Client ${i + 1}`;
    if (!UUID.test(e.packageId)) return { error: `${n}: pilih layanan dan paket.`, entryIndex: i };
    const item: Record<string, string> = { package_id: e.packageId, institution: (e.institution ?? "").trim().slice(0, 80) };

    if (e.clientId && UUID.test(e.clientId)) {
      item.client_id = e.clientId;
    } else {
      const name = (e.name ?? "").trim();
      const wa = normalizeWhatsapp(e.whatsapp ?? "");
      if (!name) return { error: `${n}: isi nama client.`, entryIndex: i };
      if (!isValidWhatsapp(wa)) return { error: `${n}: nomor WhatsApp belum benar.`, entryIndex: i };
      item.name = name.slice(0, 80);
      item.whatsapp = wa;
    }

    if (e.sessionId && UUID.test(e.sessionId)) {
      item.session_id = e.sessionId;
    } else {
      const iso = jakartaInputToIso(e.examAt ?? "");
      if (!iso) return { error: `${n}: pilih jadwal ujian.`, entryIndex: i };
      if (new Date(iso).getTime() < Date.now()) return { error: `${n}: jadwal ujian sudah lewat.`, entryIndex: i };
      item.exam_at = iso;
    }

    if (e.promoId && UUID.test(e.promoId)) item.promo_code_id = e.promoId;
    items.push(item);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_bookings", {
    p_items: items,
    p_plan: plan === "full" ? "full" : "down_payment",
  });
  if (error || !data) return { error: friendlyError(error?.message ?? "") };

  // A draft autosave can land while the bookings are being created.
  await supabase.from("booking_drafts").delete().eq("reseller_id", user.id);

  const ids = data.map((d) => d.booking_id);
  const { data: rows } = await supabase.from("booking_list").select("*").in("id", ids);
  const origin = await appOrigin();
  const shop = user.display_name || "kami";

  const created = ((rows ?? []) as BookingListRow[])
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    .map((b) => {
      const url = `${origin}${payPath(b.public_token)}`;
      return { code: b.code, client_name: b.client_name, total: b.total, url, waUrl: waLink(b.client_whatsapp, paymentMessage(b, url, shop)) };
    });

  revalidatePath("/", "layout");
  return { created };
}
