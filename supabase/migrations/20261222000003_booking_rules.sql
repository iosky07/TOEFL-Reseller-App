-- Booking rules for the reseller pages.
-- A reseller can't pick their own price: it comes from the catalog, a promo
-- code is checked on the server, and an exam session can't be overbooked.

create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Internal helpers (not exposed through the API)
-- ---------------------------------------------------------------------------

-- Discount a promo code gives on a package right now, or null if it isn't valid.
create or replace function private.promo_discount(p_promo_id uuid, p_package_id uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select least(pc.discount, p.price)
  from public.promo_codes pc
  join public.service_packages p on p.id = p_package_id
  where pc.id = p_promo_id
    and pc.is_active
    and (pc.service_id is null or pc.service_id = p.service_id)
    and (pc.valid_from is null or pc.valid_from <= now())
    and (pc.valid_until is null or pc.valid_until > now())
    and (pc.max_uses is null
         or (select count(*) from public.bookings b where b.promo_code_id = pc.id) < pc.max_uses);
$$;

-- Takes a seat in a session: locks it, checks it belongs to the package's
-- service and still has room, and returns its start time.
create or replace function private.take_session_seat(p_session_id uuid, p_package_id uuid)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s record;
  taken int;
begin
  select es.* into s
  from public.exam_sessions es
  join public.service_packages p on p.service_id = es.service_id
  where es.id = p_session_id and p.id = p_package_id and es.is_active and es.starts_at > now()
  for update of es;

  if not found then
    raise exception 'Jadwal ini tidak tersedia untuk layanan tersebut';
  end if;

  select count(*) into taken
  from public.bookings b
  where b.session_id = p_session_id and b.exam_status <> 'cancelled';

  if taken >= s.capacity then
    raise exception 'Jadwal ini sudah penuh';
  end if;
  return s.starts_at;
end;
$$;

revoke all on function private.promo_discount(uuid, uuid) from public;
revoke all on function private.take_session_seat(uuid, uuid) from public;
grant execute on function private.promo_discount(uuid, uuid) to authenticated, service_role;
grant execute on function private.take_session_seat(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Stricter booking guard
-- ---------------------------------------------------------------------------
create or replace function public.guard_booking_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_reseller boolean := current_user in ('authenticated', 'anon') and not public.is_owner();
  pkg record;
  d int;
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.reseller_id = new.reseller_id) then
    raise exception 'Client does not belong to this reseller';
  end if;

  if not is_reseller then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.price is distinct from old.price
       or new.discount is distinct from old.discount
       or new.promo_code_id is distinct from old.promo_code_id
       or new.package_id is distinct from old.package_id
       or new.amount_paid is distinct from old.amount_paid
       or new.payment_status is distinct from old.payment_status
       or new.exam_status is distinct from old.exam_status
       or new.score is distinct from old.score
       or new.certificate_url is distinct from old.certificate_url
       or new.reseller_id is distinct from old.reseller_id
       or new.public_token is distinct from old.public_token
       or new.public_token_expires_at is distinct from old.public_token_expires_at then
      raise exception 'Only the owner can change prices, payments or results';
    end if;
    if new.session_id is distinct from old.session_id and new.session_id is not null then
      new.exam_at := private.take_session_seat(new.session_id, new.package_id);
    end if;
    return new;
  end if;

  -- INSERT by a reseller
  select p.price, p.is_active and s.is_active as active into pkg
  from public.service_packages p
  join public.services s on s.id = p.service_id
  where p.id = new.package_id;

  if not found or not pkg.active then
    raise exception 'Paket ini sudah tidak tersedia';
  end if;

  new.price := pkg.price;
  new.discount := 0;
  if new.promo_code_id is not null then
    d := private.promo_discount(new.promo_code_id, new.package_id);
    if d is null then
      raise exception 'Kode promo tidak berlaku';
    end if;
    new.discount := d;
  end if;

  if new.session_id is not null then
    new.exam_at := private.take_session_seat(new.session_id, new.package_id);
  end if;

  new.amount_paid := 0;
  new.payment_status := 'unpaid';
  new.exam_status := 'scheduled';
  new.score := null;
  new.certificate_url := null;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions the reseller pages call
-- ---------------------------------------------------------------------------

-- Upcoming sessions of a service with seats left (all resellers' bookings count).
create or replace function public.session_availability(p_service_id uuid)
returns table (id uuid, starts_at timestamptz, capacity int, booked int)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.starts_at, s.capacity,
         (select count(*)::int from public.bookings b where b.session_id = s.id and b.exam_status <> 'cancelled')
  from public.exam_sessions s
  where s.service_id = p_service_id
    and s.is_active
    and s.starts_at > now()
    and public.is_active_user()
  order by s.starts_at
  limit 50;
$$;

-- Looks up a promo code for a package. Returns no row when it isn't valid.
create or replace function public.check_promo(p_code text, p_package_id uuid)
returns table (id uuid, code text, discount int)
language sql
stable
security definer
set search_path = ''
as $$
  select pc.id, pc.code, private.promo_discount(pc.id, p_package_id)
  from public.promo_codes pc
  where pc.code = upper(trim(p_code))
    and public.is_active_user()
    and private.promo_discount(pc.id, p_package_id) is not null;
$$;

-- Creates several bookings at once, all or nothing. Runs with the caller's
-- rights, so row-level security and the booking guard apply.
-- Each item: { client_id? | name, whatsapp, institution?, package_id,
--              session_id? | exam_at, promo_code_id? }
create or replace function public.create_bookings(p_items jsonb, p_plan public.payment_plan)
returns table (booking_id uuid, booking_code text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  item jsonb;
  cid uuid;
  pkg_price int;
begin
  if uid is null then
    raise exception 'Silakan masuk dulu';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then
    raise exception 'Isi 1 sampai 20 client';
  end if;

  for item in select value from jsonb_array_elements(p_items) loop
    cid := nullif(item ->> 'client_id', '')::uuid;
    if cid is null then
      insert into public.clients as c (reseller_id, name, whatsapp, institution)
      values (uid, trim(item ->> 'name'), item ->> 'whatsapp', coalesce(trim(item ->> 'institution'), ''))
      on conflict (reseller_id, whatsapp)
        do update set name = excluded.name, institution = excluded.institution
      returning c.id into cid;
    end if;

    if nullif(item ->> 'session_id', '') is null and nullif(item ->> 'exam_at', '') is null then
      raise exception 'Pilih jadwal ujian untuk setiap client';
    end if;

    select p.price into pkg_price from public.service_packages p where p.id = (item ->> 'package_id')::uuid;

    insert into public.bookings as b
      (reseller_id, client_id, package_id, session_id, exam_at, institution, price, promo_code_id, payment_plan)
    values (
      uid, cid, (item ->> 'package_id')::uuid,
      nullif(item ->> 'session_id', '')::uuid,
      coalesce(nullif(item ->> 'exam_at', '')::timestamptz, now()),
      coalesce(trim(item ->> 'institution'), ''),
      coalesce(pkg_price, 0),
      nullif(item ->> 'promo_code_id', '')::uuid,
      p_plan
    )
    returning b.id, b.code into booking_id, booking_code;
    return next;
  end loop;

  delete from public.booking_drafts where reseller_id = uid;
end;
$$;

revoke all on function public.session_availability(uuid) from public, anon;
revoke all on function public.check_promo(text, uuid) from public, anon;
revoke all on function public.create_bookings(jsonb, public.payment_plan) from public, anon;
grant execute on function public.session_availability(uuid) to authenticated;
grant execute on function public.check_promo(text, uuid) to authenticated;
grant execute on function public.create_bookings(jsonb, public.payment_plan) to authenticated;

-- ---------------------------------------------------------------------------
-- Flat booking list for the reseller pages (row-level security still applies)
-- ---------------------------------------------------------------------------
create or replace view public.booking_list
with (security_invoker = true)
as
select
  b.id, b.code, b.reseller_id, b.client_id,
  c.name as client_name, c.whatsapp as client_whatsapp, c.institution as client_institution,
  b.package_id, p.label as package_label, p.min_down_payment,
  s.id as service_id, s.name as service_name,
  b.session_id, b.exam_at, b.institution,
  b.price, b.discount, b.total, b.payment_plan, b.amount_paid, b.payment_status,
  b.exam_status, b.score, b.certificate_url,
  b.public_token, b.public_token_expires_at, b.created_at
from public.bookings b
join public.clients c on c.id = b.client_id
join public.service_packages p on p.id = b.package_id
join public.services s on s.id = p.service_id;

grant select on public.booking_list to authenticated;
revoke all on public.booking_list from anon;

create index if not exists bookings_reseller_created_idx on public.bookings (reseller_id, created_at desc);
