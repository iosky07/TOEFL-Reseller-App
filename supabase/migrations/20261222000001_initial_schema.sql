-- Initial schema for the reseller app.
-- Roles: owner (runs the business) and reseller (books exams for their own clients).
-- Clients never log in; they open a private payment link instead.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('owner', 'reseller');
create type public.payment_plan as enum ('down_payment', 'full');
create type public.payment_status as enum ('unpaid', 'partial', 'paid', 'refunded');
create type public.exam_status as enum ('scheduled', 'waiting_result', 'passed', 'failed', 'cancelled');
create type public.payment_method as enum ('qris', 'manual');
create type public.payment_attempt_status as enum ('pending', 'paid', 'expired', 'failed');
create type public.theme_preference as enum ('light', 'dark', 'system');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'reseller',
  display_name text not null default '',
  shop_slug text unique check (shop_slug ~ '^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$'),
  whatsapp text,
  logo_url text,
  brand_color text not null default '#0E6F5C' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  theme public.theme_preference not null default 'system',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Runs with the definer's rights so policies can call it without recursion.
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'owner' and is_active
  );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active
  );
$$;

-- Accounts are created by the owner (no public sign-up). Every new auth user
-- gets a reseller profile; the role can only be changed by the owner.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Resellers may edit their own profile, but not their role or active flag.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_owner() and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    raise exception 'Only the owner can change role or active status';
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- Catalog: categories, services, packages, exam sessions, promo codes
-- ---------------------------------------------------------------------------
create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.service_categories (id) on delete restrict,
  name text not null,
  description text not null default '',
  terms text[] not null default '{}',
  is_active boolean not null default true,
  available_from timestamptz,
  available_until timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (available_until is null or available_from is null or available_until > available_from)
);
create index services_category_idx on public.services (category_id);
create trigger services_updated_at before update on public.services
  for each row execute function public.set_updated_at();

create table public.service_packages (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  label text not null,
  price int not null check (price >= 0),
  min_down_payment int not null default 0 check (min_down_payment >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  check (min_down_payment <= price)
);
create index service_packages_service_idx on public.service_packages (service_id);

create table public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services (id) on delete cascade,
  starts_at timestamptz not null,
  capacity int not null check (capacity > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (service_id, starts_at)
);
create index exam_sessions_service_time_idx on public.exam_sessions (service_id, starts_at);

create table public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code)),
  discount int not null check (discount > 0),
  service_id uuid references public.services (id) on delete cascade,
  valid_from timestamptz,
  valid_until timestamptz,
  max_uses int check (max_uses is null or max_uses > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clients, bookings, payments, drafts
-- ---------------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  reseller_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  whatsapp text not null check (whatsapp ~ '^\+?[0-9]{8,16}$'),
  institution text not null default '',
  created_at timestamptz not null default now(),
  unique (reseller_id, whatsapp)
);
create index clients_reseller_idx on public.clients (reseller_id);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('GR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  reseller_id uuid not null references public.profiles (id) on delete restrict,
  client_id uuid not null references public.clients (id) on delete restrict,
  package_id uuid not null references public.service_packages (id) on delete restrict,
  session_id uuid references public.exam_sessions (id) on delete set null,
  exam_at timestamptz not null,
  institution text not null default '',
  price int not null check (price >= 0),
  discount int not null default 0 check (discount >= 0),
  total int generated always as (greatest(price - discount, 0)) stored,
  promo_code_id uuid references public.promo_codes (id) on delete set null,
  payment_plan public.payment_plan not null default 'down_payment',
  amount_paid int not null default 0 check (amount_paid >= 0),
  payment_status public.payment_status not null default 'unpaid',
  exam_status public.exam_status not null default 'scheduled',
  score int check (score is null or score >= 0),
  certificate_url text,
  public_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  public_token_expires_at timestamptz not null default (now() + interval '60 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_reseller_exam_idx on public.bookings (reseller_id, exam_at desc);
create index bookings_client_idx on public.bookings (client_id);
create index bookings_package_idx on public.bookings (package_id);
create index bookings_session_idx on public.bookings (session_id);
create index bookings_promo_idx on public.bookings (promo_code_id);
create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

-- A booking's client must belong to the same reseller.
create or replace function public.guard_booking_write()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.reseller_id = new.reseller_id) then
    raise exception 'Client does not belong to this reseller';
  end if;

  if tg_op = 'UPDATE' and current_user in ('authenticated', 'anon') and not public.is_owner() then
    if new.price is distinct from old.price
       or new.discount is distinct from old.discount
       or new.amount_paid is distinct from old.amount_paid
       or new.payment_status is distinct from old.payment_status
       or new.exam_status is distinct from old.exam_status
       or new.score is distinct from old.score
       or new.certificate_url is distinct from old.certificate_url
       or new.reseller_id is distinct from old.reseller_id
       or new.public_token is distinct from old.public_token then
      raise exception 'Only the owner can change prices, payments or results';
    end if;
  end if;

  if tg_op = 'INSERT' and current_user in ('authenticated', 'anon') and not public.is_owner() then
    new.amount_paid := 0;
    new.payment_status := 'unpaid';
    new.exam_status := 'scheduled';
    new.score := null;
    new.certificate_url := null;
  end if;
  return new;
end;
$$;

create trigger bookings_guard before insert or update on public.bookings
  for each row execute function public.guard_booking_write();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  amount int not null check (amount > 0),
  method public.payment_method not null default 'qris',
  status public.payment_attempt_status not null default 'pending',
  provider text,
  provider_ref text unique,
  qris_payload text,
  expires_at timestamptz,
  paid_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_booking_idx on public.payments (booking_id);
create index payments_created_by_idx on public.payments (created_by);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

-- Resellers can create a pending payment request; only the owner or the
-- payment webhook (service role / server) can mark it paid.
create or replace function public.guard_payment_write()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_owner() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.paid_at := null;
    new.provider_ref := null;
    return new;
  end if;
  if new.status is distinct from old.status and not (old.status = 'pending' and new.status = 'expired') then
    raise exception 'Only the payment provider can confirm a payment';
  end if;
  if new.amount is distinct from old.amount or new.paid_at is distinct from old.paid_at or new.booking_id is distinct from old.booking_id then
    raise exception 'Payment details cannot be changed';
  end if;
  return new;
end;
$$;

create trigger payments_guard before insert or update on public.payments
  for each row execute function public.guard_payment_write();

-- Keeps bookings.amount_paid and payment_status in step with paid payments,
-- so a booking switches to "paid" (Lunas) automatically.
create or replace function public.sync_booking_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := coalesce(new.booking_id, old.booking_id);
  paid int;
  booking_total int;
begin
  select coalesce(sum(amount), 0) into paid
  from public.payments where booking_id = target and status = 'paid';

  select total into booking_total from public.bookings where id = target;

  update public.bookings
  set amount_paid = paid,
      payment_status = case
        when payment_status = 'refunded' then 'refunded'
        when paid <= 0 then 'unpaid'
        when paid >= booking_total then 'paid'
        else 'partial'
      end::public.payment_status
  where id = target;
  return null;
end;
$$;

create trigger payments_sync_booking after insert or update or delete on public.payments
  for each row execute function public.sync_booking_payment();

create table public.booking_drafts (
  reseller_id uuid primary key references public.profiles (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger booking_drafts_updated_at before update on public.booking_drafts
  for each row execute function public.set_updated_at();

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  visible_from timestamptz not null default now(),
  visible_until timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.service_categories enable row level security;
alter table public.services enable row level security;
alter table public.service_packages enable row level security;
alter table public.exam_sessions enable row level security;
alter table public.promo_codes enable row level security;
alter table public.clients enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.booking_drafts enable row level security;
alter table public.announcements enable row level security;

-- Profiles
create policy "profiles: read own or owner reads all" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or (select public.is_owner()));
create policy "profiles: update own or owner updates all" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or (select public.is_owner()))
  with check (id = (select auth.uid()) or (select public.is_owner()));

-- Catalog: active users read; owner writes
create policy "categories: read" on public.service_categories
  for select to authenticated using ((select public.is_active_user()));
create policy "categories: owner writes" on public.service_categories
  for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "services: read" on public.services
  for select to authenticated using ((select public.is_active_user()));
create policy "services: owner writes" on public.services
  for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "packages: read" on public.service_packages
  for select to authenticated using ((select public.is_active_user()));
create policy "packages: owner writes" on public.service_packages
  for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "sessions: read" on public.exam_sessions
  for select to authenticated using ((select public.is_active_user()));
create policy "sessions: owner writes" on public.exam_sessions
  for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

create policy "promo: owner only" on public.promo_codes
  for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

-- Clients: each reseller sees only their own
create policy "clients: own or owner" on public.clients
  for all to authenticated
  using ((reseller_id = (select auth.uid()) and (select public.is_active_user())) or (select public.is_owner()))
  with check ((reseller_id = (select auth.uid()) and (select public.is_active_user())) or (select public.is_owner()));

-- Bookings
create policy "bookings: read own or owner" on public.bookings
  for select to authenticated using (reseller_id = (select auth.uid()) or (select public.is_owner()));
create policy "bookings: insert own" on public.bookings
  for insert to authenticated
  with check ((reseller_id = (select auth.uid()) and (select public.is_active_user())) or (select public.is_owner()));
create policy "bookings: update own or owner" on public.bookings
  for update to authenticated
  using (reseller_id = (select auth.uid()) or (select public.is_owner()))
  with check (reseller_id = (select auth.uid()) or (select public.is_owner()));
create policy "bookings: owner deletes" on public.bookings
  for delete to authenticated using ((select public.is_owner()));

-- Payments
create policy "payments: read own bookings or owner" on public.payments
  for select to authenticated using (
    (select public.is_owner())
    or exists (select 1 from public.bookings b where b.id = booking_id and b.reseller_id = (select auth.uid()))
  );
create policy "payments: request for own booking" on public.payments
  for insert to authenticated with check (
    (select public.is_owner())
    or ((select public.is_active_user()) and exists (select 1 from public.bookings b where b.id = booking_id and b.reseller_id = (select auth.uid())))
  );
create policy "payments: update own bookings or owner" on public.payments
  for update to authenticated using (
    (select public.is_owner())
    or exists (select 1 from public.bookings b where b.id = booking_id and b.reseller_id = (select auth.uid()))
  );

-- Drafts: private to each reseller
create policy "drafts: own" on public.booking_drafts
  for all to authenticated
  using (reseller_id = (select auth.uid()))
  with check (reseller_id = (select auth.uid()));

-- Announcements
create policy "announcements: read" on public.announcements
  for select to authenticated using ((select public.is_active_user()));
create policy "announcements: owner writes" on public.announcements
  for all to authenticated using ((select public.is_owner())) with check ((select public.is_owner()));

-- ---------------------------------------------------------------------------
-- Public payment page: clients have no account, so they read one booking by
-- its secret token through this function only.
-- ---------------------------------------------------------------------------
create or replace function public.get_public_booking(p_token text)
returns table (
  code text,
  client_name text,
  service_name text,
  package_label text,
  exam_at timestamptz,
  price int,
  discount int,
  total int,
  amount_paid int,
  payment_status public.payment_status,
  reseller_name text,
  reseller_whatsapp text,
  brand_color text,
  logo_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.code, c.name, s.name, p.label, b.exam_at, b.price, b.discount, b.total,
         b.amount_paid, b.payment_status, r.display_name, r.whatsapp, r.brand_color, r.logo_url
  from public.bookings b
  join public.clients c on c.id = b.client_id
  join public.service_packages p on p.id = b.package_id
  join public.services s on s.id = p.service_id
  join public.profiles r on r.id = b.reseller_id
  where b.public_token = p_token
    and b.public_token_expires_at > now()
    and length(p_token) = 48;
$$;

revoke all on function public.get_public_booking(text) from public;
grant execute on function public.get_public_booking(text) to anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.sync_booking_payment() from public, anon, authenticated;
