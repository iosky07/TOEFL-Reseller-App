import type { PaymentPlan } from "@/lib/database.types";

export type CatalogPackage = { id: string; label: string; price: number; min_down_payment: number };
export type CatalogService = { id: string; category_id: string; name: string; description: string; terms: string[]; packages: CatalogPackage[] };
export type CatalogCategory = { id: string; name: string };
export type SavedClient = { id: string; name: string; whatsapp: string; institution: string };
export type Session = { id: string; starts_at: string; left: number };

export type Entry = {
  key: string;
  serviceId: string;
  packageId: string;
  clientId: string;
  name: string;
  whatsapp: string;
  institution: string;
  sessionId: string;
  /** Jakarta wall time from a date-time field, e.g. 2026-12-24T08:00 */
  examAt: string;
  promoCode: string;
  promoId: string;
  promoDiscount: number;
};

export type Draft = { entries: Entry[]; plan: PaymentPlan };

export type CreatedBooking = {
  code: string;
  client_name: string;
  total: number;
  url: string;
  waUrl: string;
};

export type SubmitResult = { error?: string; entryIndex?: number; created?: CreatedBooking[] };
