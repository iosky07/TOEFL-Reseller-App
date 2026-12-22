-- QRIS payment requests and the simulated payment used until a real gateway
-- is connected. A reseller creates a QRIS for a client; the client pays it on
-- the public payment page; the booking turns Lunas through sync_booking_payment.

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
create table if not exists private.settings (
  id boolean primary key default true check (id),
  -- True while there is no payment gateway: the payment page shows a
  -- "simulate payment" button. Turn off before going live.
  simulate_payments boolean not null default true
);
insert into private.settings (id) values (true) on conflict do nothing;
revoke all on private.settings from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reseller (or owner) creates a QRIS for a booking
-- ---------------------------------------------------------------------------
create or replace function public.request_qris(p_booking_id uuid, p_amount int)
returns public.payments
language plpgsql
security invoker
set search_path = ''
as $$
declare
  b record;
  p public.payments;
begin
  select id, code, total, amount_paid, payment_status, exam_status into b
  from public.bookings where id = p_booking_id;

  if not found then
    raise exception 'Booking tidak ditemukan';
  end if;
  if b.payment_status in ('paid', 'refunded') or b.exam_status = 'cancelled' then
    raise exception 'Booking ini tidak perlu dibayar lagi';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > b.total - b.amount_paid then
    raise exception 'Nominal QRIS tidak valid';
  end if;

  update public.payments set status = 'expired'
  where booking_id = p_booking_id and status = 'pending';

  insert into public.payments (booking_id, amount, method, status, provider, qris_payload, expires_at)
  values (
    p_booking_id, p_amount, 'qris', 'pending', 'simulasi',
    'SIMULASI-QRIS|' || b.code || '|' || p_amount || '|' || replace(gen_random_uuid()::text, '-', ''),
    now() + interval '24 hours'
  )
  returning * into p;
  return p;
end;
$$;

revoke all on function public.request_qris(uuid, int) from public, anon;
grant execute on function public.request_qris(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------
-- Public payment page: current QRIS and the simulated payment
-- ---------------------------------------------------------------------------
create or replace function public.get_public_qris(p_token text)
returns table (payment_id uuid, amount int, qris_payload text, expires_at timestamptz, simulate boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.amount, p.qris_payload, p.expires_at,
         (select s.simulate_payments from private.settings s)
  from public.bookings b
  join public.payments p on p.booking_id = b.id
  where b.public_token = p_token
    and length(p_token) = 48
    and b.public_token_expires_at > now()
    and p.method = 'qris'
    and p.status = 'pending'
    and (p.expires_at is null or p.expires_at > now())
  order by p.created_at desc
  limit 1;
$$;

create or replace function public.simulate_qris_payment(p_token text, p_payment_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  pid uuid;
begin
  if not coalesce((select s.simulate_payments from private.settings s), false) then
    raise exception 'Simulasi pembayaran sudah dimatikan';
  end if;

  select p.id into pid
  from public.payments p
  join public.bookings b on b.id = p.booking_id
  where p.id = p_payment_id
    and b.public_token = p_token
    and length(p_token) = 48
    and b.public_token_expires_at > now()
    and p.status = 'pending'
    and (p.expires_at is null or p.expires_at > now())
  for update of p;

  if pid is null then
    return false;
  end if;

  update public.payments
  set status = 'paid', paid_at = now(), provider_ref = 'SIM-' || replace(gen_random_uuid()::text, '-', '')
  where id = pid;
  return true;
end;
$$;

revoke all on function public.get_public_qris(text) from public, authenticated;
revoke all on function public.simulate_qris_payment(text, uuid) from public, authenticated;
grant execute on function public.get_public_qris(text) to anon;
grant execute on function public.simulate_qris_payment(text, uuid) to anon;

-- ---------------------------------------------------------------------------
-- Lists for the pages (row-level security still applies)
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
  b.public_token, b.public_token_expires_at, b.created_at,
  r.display_name as reseller_name
from public.bookings b
join public.clients c on c.id = b.client_id
join public.service_packages p on p.id = b.package_id
join public.services s on s.id = p.service_id
join public.profiles r on r.id = b.reseller_id;

create or replace view public.payment_list
with (security_invoker = true)
as
select
  pay.id, pay.booking_id, pay.amount, pay.method, pay.status, pay.provider, pay.provider_ref,
  pay.expires_at, pay.paid_at, pay.created_at,
  b.code as booking_code, b.reseller_id, b.total as booking_total,
  c.name as client_name, r.display_name as reseller_name
from public.payments pay
join public.bookings b on b.id = pay.booking_id
join public.clients c on c.id = b.client_id
join public.profiles r on r.id = b.reseller_id;

grant select on public.payment_list to authenticated;
revoke all on public.payment_list from anon;

create index if not exists payments_status_paid_idx on public.payments (status, paid_at desc);
