import type { ExamStatus, PaymentStatus } from "@/lib/database.types";

export const TIME_ZONE = "Asia/Jakarta";

const rupiah = new Intl.NumberFormat("id-ID");

export function formatRupiah(value: number) {
  return `Rp ${rupiah.format(value)}`;
}

/** Short amount for tight spots: 150rb, 1,2jt. */
export function formatRupiahShort(value: number) {
  if (value >= 1_000_000) return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value / 1_000_000)}jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}rb`;
  return String(value);
}

export function formatExamDate(iso: string) {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  })
    .format(new Date(iso))
    .replace(/\./g, ":");
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("id-ID", { ...opts, timeZone: TIME_ZONE }).format(new Date(iso));
}

/** "2026-12" for the current month in Jakarta. */
export function currentMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: TIME_ZONE }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  return `${y}-${m}`;
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Start and end (exclusive) of a "YYYY-MM" month in Jakarta, as ISO strings. */
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: `${month}-01T00:00:00+07:00`, to: `${next}-01T00:00:00+07:00` };
}

export function monthLabel(month: string) {
  return formatDate(`${month}-15T12:00:00+07:00`, { month: "long", year: "numeric" });
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** "2026-12-24T08:00" typed in a date-time field, read as Jakarta time. */
export function jakartaInputToIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Turns 0812-3456-7890 or +62 812 3456 7890 into 6281234567890. */
export function normalizeWhatsapp(input: string) {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  return digits;
}

export function isValidWhatsapp(digits: string) {
  return /^[0-9]{8,16}$/.test(digits);
}

/** 6281234567890 → 0812 3456 7890 */
export function formatWhatsapp(digits: string) {
  const local = digits.startsWith("62") ? `0${digits.slice(2)}` : digits;
  return local.replace(/(\d{4})(\d{4})(\d+)/, "$1 $2 $3");
}

export function remaining(total: number, paid: number) {
  return Math.max(total - paid, 0);
}

export type Tone = "brand" | "warn" | "bad" | "info" | "muted";

export function paymentLabel(status: PaymentStatus, total: number, paid: number): { text: string; tone: Tone } {
  switch (status) {
    case "paid":
      return { text: "Lunas", tone: "brand" };
    case "partial":
      return { text: `Kurang ${formatRupiahShort(remaining(total, paid))}`, tone: "warn" };
    case "refunded":
      return { text: "Refund", tone: "muted" };
    default:
      return { text: "Belum bayar", tone: "bad" };
  }
}

export function examLabel(status: ExamStatus, score: number | null): { text: string; tone: Tone } {
  switch (status) {
    case "waiting_result":
      return { text: "Menunggu hasil", tone: "info" };
    case "passed":
      return { text: score != null ? `Berhasil · ${score}` : "Berhasil", tone: "brand" };
    case "failed":
      return { text: "Gagal", tone: "bad" };
    case "cancelled":
      return { text: "Batal", tone: "muted" };
    default:
      return { text: "Terjadwal", tone: "muted" };
  }
}

export function waLink(digits: string, text: string) {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function paymentMessage(b: { client_name: string; service_name: string; package_label: string; total: number; amount_paid: number }, url: string, shopName: string) {
  const due = remaining(b.total, b.amount_paid);
  return `Halo ${b.client_name}, ini link pembayaran ${b.service_name} (${b.package_label}) dari ${shopName}. Sisa tagihan ${formatRupiah(due)}. Bayar lewat QRIS di sini: ${url}`;
}

/** Current time in ms. Kept here so server components can read the clock. */
export function nowMs() {
  return Date.now();
}
