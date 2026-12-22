"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import type { ExamStatus } from "@/lib/database.types";
import { jakartaInputToIso } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string; ok?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => {
  const n = Number.parseInt(str(f, k).replace(/\D/g, ""), 10);
  return Number.isFinite(n) ? n : null;
};

async function owner() {
  await requireRole("owner");
  return createClient();
}

function done(ok: string): ActionState {
  revalidatePath("/", "layout");
  return { ok };
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------
export async function recordManualPayment(_p: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await owner();
  const code = str(f, "code").toUpperCase();
  const amount = int(f, "amount");
  if (!code) return { error: "Isi kode booking." };
  if (!amount || amount <= 0) return { error: "Isi nominal pembayaran." };

  const { data: b } = await supabase.from("bookings").select("id, total, amount_paid").eq("code", code).maybeSingle();
  if (!b) return { error: `Booking ${code} tidak ditemukan.` };
  if (amount > b.total - b.amount_paid) return { error: "Nominal melebihi sisa tagihan." };

  const { error } = await supabase
    .from("payments")
    .insert({ booking_id: b.id, amount, method: "manual", status: "paid", paid_at: new Date().toISOString(), provider: "manual" });
  if (error) return { error: "Gagal mencatat pembayaran." };
  return done(`Pembayaran ${code} tercatat ✓`);
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------
const EXAM_STATUSES: ExamStatus[] = ["scheduled", "waiting_result", "passed", "failed", "cancelled"];

export async function saveResult(_p: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await owner();
  const id = str(f, "id");
  const status = str(f, "exam_status") as ExamStatus;
  const scoreRaw = str(f, "score");
  const cert = str(f, "certificate_url");
  if (!UUID.test(id) || !EXAM_STATUSES.includes(status)) return { error: "Data tidak valid." };
  const score = scoreRaw ? Number.parseInt(scoreRaw, 10) : null;
  if (score != null && (!Number.isFinite(score) || score < 0 || score > 10000)) return { error: "Skor tidak valid." };
  if (cert && !/^https:\/\/\S+$/.test(cert)) return { error: "Link sertifikat harus diawali https://" };

  const { error } = await supabase
    .from("bookings")
    .update({ exam_status: status, score, certificate_url: cert || null })
    .eq("id", id);
  if (error) return { error: "Gagal menyimpan hasil." };
  return done("Tersimpan ✓");
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------
export async function addCategory(_p: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await owner();
  const name = str(f, "name").toUpperCase();
  if (!name) return { error: "Isi nama kategori." };
  const { count } = await supabase.from("service_categories").select("id", { count: "exact", head: true });
  const { error } = await supabase.from("service_categories").insert({ name: name.slice(0, 40), sort_order: (count ?? 0) + 1 });
  if (error) return { error: error.code === "23505" ? "Kategori ini sudah ada." : "Gagal menambah kategori." };
  return done("Kategori ditambah ✓");
}

export async function addService(_p: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await owner();
  const categoryId = str(f, "category_id");
  const name = str(f, "name");
  const description = str(f, "description");
  const terms = str(f, "terms")
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10);
  if (!UUID.test(categoryId)) return { error: "Pilih kategori." };
  if (!name) return { error: "Isi nama layanan." };
  const { error } = await supabase
    .from("services")
    .insert({ category_id: categoryId, name: name.slice(0, 80), description: description.slice(0, 300), terms });
  if (error) return { error: "Gagal menambah layanan." };
  return done("Layanan ditambah ✓");
}

export async function toggleService(id: string, active: boolean) {
  const supabase = await owner();
  if (!UUID.test(id)) return;
  await supabase.from("services").update({ is_active: active }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function savePackage(_p: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await owner();
  const id = str(f, "id");
  const serviceId = str(f, "service_id");
  const label = str(f, "label");
  const price = int(f, "price");
  const dp = int(f, "min_down_payment") ?? 0;
  const active = f.get("is_active") === "on";
  if (!label) return { error: "Isi nama paket." };
  if (price == null) return { error: "Isi harga." };
  if (dp > price) return { error: "DP tidak boleh lebih dari harga." };

  const values = { label: label.slice(0, 40), price, min_down_payment: dp, is_active: active };
  const { error } = UUID.test(id)
    ? await supabase.from("service_packages").update(values).eq("id", id)
    : UUID.test(serviceId)
      ? await supabase.from("service_packages").insert({ ...values, service_id: serviceId })
      : { error: { message: "missing service" } };
  if (error) return { error: "Gagal menyimpan paket." };
  return done(UUID.test(id) ? "Paket disimpan ✓" : "Paket ditambah ✓");
}

export async function addSession(_p: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await owner();
  const serviceId = str(f, "service_id");
  const startsAt = jakartaInputToIso(str(f, "starts_at"));
  const capacity = int(f, "capacity");
  if (!UUID.test(serviceId)) return { error: "Layanan tidak valid." };
  if (!startsAt) return { error: "Isi tanggal dan jam sesi." };
  if (new Date(startsAt).getTime() < Date.now()) return { error: "Jadwal sudah lewat." };
  if (!capacity || capacity < 1 || capacity > 1000) return { error: "Kuota 1–1000." };
  const { error } = await supabase.from("exam_sessions").insert({ service_id: serviceId, starts_at: startsAt, capacity });
  if (error) return { error: error.code === "23505" ? "Sesi di jam ini sudah ada." : "Gagal menambah sesi." };
  return done("Sesi ditambah ✓");
}

export async function toggleSession(id: string, active: boolean) {
  const supabase = await owner();
  if (!UUID.test(id)) return;
  await supabase.from("exam_sessions").update({ is_active: active }).eq("id", id);
  revalidatePath("/", "layout");
}

export async function addPromo(_p: ActionState, f: FormData): Promise<ActionState> {
  const supabase = await owner();
  const code = str(f, "code").toUpperCase().replace(/\s/g, "");
  const discount = int(f, "discount");
  const serviceId = str(f, "service_id");
  const until = str(f, "valid_until");
  const maxUses = int(f, "max_uses");
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { error: "Kode 3–30 karakter: huruf, angka, - atau _." };
  if (!discount || discount <= 0) return { error: "Isi potongan harga." };
  const validUntil = until ? jakartaInputToIso(`${until}T23:59`) : null;
  if (until && !validUntil) return { error: "Tanggal berakhir tidak valid." };

  const { error } = await supabase.from("promo_codes").insert({
    code,
    discount,
    service_id: UUID.test(serviceId) ? serviceId : null,
    valid_until: validUntil,
    max_uses: maxUses && maxUses > 0 ? maxUses : null,
  });
  if (error) return { error: error.code === "23505" ? "Kode promo ini sudah ada." : "Gagal menambah promo." };
  return done(`Promo ${code} ditambah ✓`);
}

export async function togglePromo(id: string, active: boolean) {
  const supabase = await owner();
  if (!UUID.test(id)) return;
  await supabase.from("promo_codes").update({ is_active: active }).eq("id", id);
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------------
// Resellers
// ---------------------------------------------------------------------------
export async function setResellerActive(id: string, active: boolean) {
  const supabase = await owner();
  if (!UUID.test(id)) return;
  await supabase.from("profiles").update({ is_active: active }).eq("id", id).eq("role", "reseller");
  revalidatePath("/", "layout");
}

export async function createReseller(_p: ActionState, f: FormData): Promise<ActionState> {
  await requireRole("owner");
  const email = str(f, "email").toLowerCase();
  const name = str(f, "display_name");
  const password = String(f.get("password") ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Email belum benar." };
  if (!name) return { error: "Isi nama reseller." };
  if (password.length < 8) return { error: "Password awal minimal 8 karakter." };

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();
  if (!admin) return { error: "Kunci admin Supabase belum diatur di server." };
  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name.slice(0, 60) },
  });
  if (error) return { error: error.message.includes("already") ? "Email ini sudah terdaftar." : "Gagal membuat akun." };
  return done(`Akun ${email} dibuat ✓`);
}
