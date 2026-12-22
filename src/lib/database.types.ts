// Types for the Supabase schema in supabase/migrations.
// Once a Supabase project exists, regenerate with:
//   npx supabase gen types typescript --project-id <id> > src/lib/database.types.ts

type Timestamp = string;

type Table<Row, Required extends keyof Row = never> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: [];
};

export type AppRole = "owner" | "reseller";
export type PaymentPlan = "down_payment" | "full";
export type PaymentStatus = "unpaid" | "partial" | "paid" | "refunded";
export type ExamStatus = "scheduled" | "waiting_result" | "passed" | "failed" | "cancelled";
export type PaymentMethod = "qris" | "manual";
export type PaymentAttemptStatus = "pending" | "paid" | "expired" | "failed";
export type ThemePreference = "light" | "dark" | "system";

export type Profile = {
  id: string;
  role: AppRole;
  display_name: string;
  shop_slug: string | null;
  whatsapp: string | null;
  logo_url: string | null;
  brand_color: string;
  theme: ThemePreference;
  is_active: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
};

export type ServiceCategory = { id: string; name: string; sort_order: number; created_at: Timestamp };

export type Service = {
  id: string;
  category_id: string;
  name: string;
  description: string;
  terms: string[];
  is_active: boolean;
  available_from: Timestamp | null;
  available_until: Timestamp | null;
  sort_order: number;
  created_at: Timestamp;
  updated_at: Timestamp;
};

export type ServicePackage = {
  id: string;
  service_id: string;
  label: string;
  price: number;
  min_down_payment: number;
  is_active: boolean;
  sort_order: number;
  created_at: Timestamp;
};

export type ExamSession = {
  id: string;
  service_id: string;
  starts_at: Timestamp;
  capacity: number;
  is_active: boolean;
  created_at: Timestamp;
};

export type PromoCode = {
  id: string;
  code: string;
  discount: number;
  service_id: string | null;
  valid_from: Timestamp | null;
  valid_until: Timestamp | null;
  max_uses: number | null;
  is_active: boolean;
  created_at: Timestamp;
};

export type Client = {
  id: string;
  reseller_id: string;
  name: string;
  whatsapp: string;
  institution: string;
  created_at: Timestamp;
};

export type Booking = {
  id: string;
  code: string;
  reseller_id: string;
  client_id: string;
  package_id: string;
  session_id: string | null;
  exam_at: Timestamp;
  institution: string;
  price: number;
  discount: number;
  total: number;
  promo_code_id: string | null;
  payment_plan: PaymentPlan;
  amount_paid: number;
  payment_status: PaymentStatus;
  exam_status: ExamStatus;
  score: number | null;
  certificate_url: string | null;
  public_token: string;
  public_token_expires_at: Timestamp;
  created_at: Timestamp;
  updated_at: Timestamp;
};

export type Payment = {
  id: string;
  booking_id: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentAttemptStatus;
  provider: string | null;
  provider_ref: string | null;
  qris_payload: string | null;
  expires_at: Timestamp | null;
  paid_at: Timestamp | null;
  created_by: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
};

export type BookingDraft = { reseller_id: string; data: unknown; updated_at: Timestamp };

export type Announcement = {
  id: string;
  title: string;
  body: string;
  visible_from: Timestamp;
  visible_until: Timestamp | null;
  created_at: Timestamp;
};

export type PublicBooking = {
  code: string;
  client_name: string;
  service_name: string;
  package_label: string;
  exam_at: Timestamp;
  price: number;
  discount: number;
  total: number;
  amount_paid: number;
  payment_status: PaymentStatus;
  reseller_name: string;
  reseller_whatsapp: string | null;
  brand_color: string;
  logo_url: string | null;
};

export type BookingListRow = {
  id: string;
  code: string;
  reseller_id: string;
  client_id: string;
  client_name: string;
  client_whatsapp: string;
  client_institution: string;
  package_id: string;
  package_label: string;
  min_down_payment: number;
  service_id: string;
  service_name: string;
  session_id: string | null;
  exam_at: Timestamp;
  institution: string;
  price: number;
  discount: number;
  total: number;
  payment_plan: PaymentPlan;
  amount_paid: number;
  payment_status: PaymentStatus;
  exam_status: ExamStatus;
  score: number | null;
  certificate_url: string | null;
  public_token: string;
  public_token_expires_at: Timestamp;
  created_at: Timestamp;
  reseller_name: string;
};

export type PaymentListRow = {
  id: string;
  booking_id: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentAttemptStatus;
  provider: string | null;
  provider_ref: string | null;
  expires_at: Timestamp | null;
  paid_at: Timestamp | null;
  created_at: Timestamp;
  booking_code: string;
  reseller_id: string;
  booking_total: number;
  client_name: string;
  reseller_name: string;
};

export type PublicQris = { payment_id: string; amount: number; qris_payload: string; expires_at: Timestamp | null; simulate: boolean };

export type SessionAvailability = { id: string; starts_at: Timestamp; capacity: number; booked: number };

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, "id">;
      service_categories: Table<ServiceCategory, "name">;
      services: Table<Service, "category_id" | "name">;
      service_packages: Table<ServicePackage, "service_id" | "label" | "price">;
      exam_sessions: Table<ExamSession, "service_id" | "starts_at" | "capacity">;
      promo_codes: Table<PromoCode, "code" | "discount">;
      clients: Table<Client, "reseller_id" | "name" | "whatsapp">;
      bookings: {
        Row: Booking;
        Insert: Partial<Omit<Booking, "total">> &
          Pick<Booking, "reseller_id" | "client_id" | "package_id" | "exam_at" | "price">;
        Update: Partial<Omit<Booking, "total">>;
        Relationships: [];
      };
      payments: Table<Payment, "booking_id" | "amount">;
      booking_drafts: Table<BookingDraft, "reseller_id">;
      announcements: Table<Announcement, "title">;
    };
    Views: {
      booking_list: { Row: BookingListRow; Relationships: [] };
      payment_list: { Row: PaymentListRow; Relationships: [] };
    };
    Functions: {
      get_public_booking: { Args: { p_token: string }; Returns: PublicBooking[] };
      is_owner: { Args: Record<never, never>; Returns: boolean };
      is_active_user: { Args: Record<never, never>; Returns: boolean };
      session_availability: { Args: { p_service_id: string }; Returns: SessionAvailability[] };
      check_promo: { Args: { p_code: string; p_package_id: string }; Returns: { id: string; code: string; discount: number }[] };
      request_qris: { Args: { p_booking_id: string; p_amount: number }; Returns: Payment };
      get_public_qris: { Args: { p_token: string }; Returns: PublicQris[] };
      simulate_qris_payment: { Args: { p_token: string; p_payment_id: string }; Returns: boolean };
      create_bookings: {
        Args: { p_items: unknown; p_plan: PaymentPlan };
        Returns: { booking_id: string; booking_code: string }[];
      };
    };
    Enums: {
      app_role: AppRole;
      payment_plan: PaymentPlan;
      payment_status: PaymentStatus;
      exam_status: ExamStatus;
      payment_method: PaymentMethod;
      payment_attempt_status: PaymentAttemptStatus;
      theme_preference: ThemePreference;
    };
    CompositeTypes: Record<never, never>;
  };
};
