import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { BackLink, EmptyState } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BookingForm } from "./booking-form";
import type { CatalogCategory, CatalogService, Draft, SavedClient } from "./types";

export const metadata: Metadata = { title: "Booking baru" };

export default async function NewBookingPage() {
  const user = await requireRole("reseller");
  const supabase = await createClient();
  const now = new Date().toISOString();

  const [cats, services, packages, clients, draft] = await Promise.all([
    supabase.from("service_categories").select("id, name").order("sort_order"),
    supabase
      .from("services")
      .select("id, category_id, name, description, terms, available_from, available_until")
      .eq("is_active", true)
      .order("sort_order"),
    supabase.from("service_packages").select("id, service_id, label, price, min_down_payment").eq("is_active", true).order("sort_order"),
    supabase.from("clients").select("id, name, whatsapp, institution").order("name").limit(1000),
    supabase.from("booking_drafts").select("data").eq("reseller_id", user.id).maybeSingle(),
  ]);

  const catalog: CatalogService[] = (services.data ?? [])
    .filter((s) => (!s.available_from || s.available_from <= now) && (!s.available_until || s.available_until > now))
    .map((s) => ({
      id: s.id,
      category_id: s.category_id,
      name: s.name,
      description: s.description,
      terms: s.terms,
      packages: (packages.data ?? []).filter((p) => p.service_id === s.id),
    }))
    .filter((s) => s.packages.length > 0);

  const categories: CatalogCategory[] = (cats.data ?? []).filter((c) => catalog.some((s) => s.category_id === c.id));
  const saved = (draft.data?.data ?? null) as Draft | null;

  return (
    <>
      <div className="mb-2">
        <BackLink href="/">Beranda</BackLink>
      </div>
      <PageHeader title="Booking baru" />
      {catalog.length === 0 ? (
        <EmptyState title="Belum ada layanan yang bisa dibooking" body="Owner belum menambahkan layanan dan harga. Coba lagi nanti." />
      ) : (
        <BookingForm
          categories={categories}
          services={catalog}
          clients={(clients.data ?? []) as SavedClient[]}
          draft={saved && Array.isArray(saved.entries) && saved.entries.length > 0 ? saved : null}
        />
      )}
    </>
  );
}
