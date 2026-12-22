import "server-only";
import { isMonth, monthRange } from "@/lib/format";
import type { createClient } from "@/lib/supabase/server";

export const PAGE_SIZE = 20;

export type BookingFilter = "all" | "unpaid" | "waiting";

export type BookingQuery = { q?: string; filter?: BookingFilter; month?: string; page?: number };

export function readBookingQuery(sp: Record<string, string | string[] | undefined>): Required<BookingQuery> {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const filter = one(sp.status);
  const page = Number.parseInt(one(sp.page), 10);
  return {
    q: one(sp.q).trim().slice(0, 60),
    filter: filter === "unpaid" || filter === "waiting" ? filter : "all",
    month: isMonth(one(sp.month)) ? one(sp.month) : "",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Builds a filtered query on the reseller's booking list (RLS limits it to their own rows). */
export function bookingListQuery(supabase: Supabase, query: BookingQuery, opts: { count?: boolean } = {}) {
  let req = supabase.from("booking_list").select("*", opts.count ? { count: "exact" } : undefined);

  const q = (query.q ?? "").replace(/[,()*%\\:"]/g, " ").trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const parts = [`client_name.ilike.*${q}*`, `code.ilike.*${q}*`];
    if (digits.length >= 3) parts.push(`client_whatsapp.ilike.*${digits.replace(/^0/, "")}*`);
    req = req.or(parts.join(","));
  }
  if (query.filter === "unpaid") req = req.in("payment_status", ["unpaid", "partial"]);
  if (query.filter === "waiting") req = req.eq("exam_status", "waiting_result");
  if (query.month) {
    const { from, to } = monthRange(query.month);
    req = req.gte("exam_at", from).lt("exam_at", to);
  }
  return req;
}
