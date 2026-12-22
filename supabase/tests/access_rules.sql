-- Checks the access rules and the automatic "paid" status.
-- Run against a database with the migrations applied (see README).
-- Every check raises an exception on failure; the script ends with ROLLBACK.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'reseller-a@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'reseller-b@example.com');
update public.profiles set role = 'owner' where id = '00000000-0000-0000-0000-00000000000a';

create or replace function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  execute 'set local role ' || case when uid is null then 'anon' else 'authenticated' end;
end $$;

-- Owner builds the catalog.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.service_categories (id, name) values ('10000000-0000-0000-0000-000000000001', 'TOEFL');
insert into public.services (id, category_id, name) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'TOEFL ITP ETS');
insert into public.service_packages (id, service_id, label, price, min_down_payment)
  values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '500–549', 500000, 250000);
reset role;

-- Reseller A creates a client and a booking, and cannot fake payment fields.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  if (select count(*) from public.services) <> 1 then raise exception 'reseller should read the catalog'; end if;
  begin
    insert into public.service_categories (name) values ('Hack');
    raise exception 'reseller must not write the catalog';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.profiles set role = 'owner' where id = auth.uid();
    raise exception 'reseller must not promote themselves';
  exception when raise_exception then
    if sqlerrm not like 'Only the owner%' then raise; end if;
  end;
end $$;
insert into public.clients (id, reseller_id, name, whatsapp) values ('40000000-0000-0000-0000-000000000001', auth.uid(), 'Rina', '6281234567890');
insert into public.bookings (id, reseller_id, client_id, package_id, exam_at, price, payment_status, amount_paid)
  values ('50000000-0000-0000-0000-000000000001', auth.uid(), '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', now() + interval '1 day', 500000, 'paid', 500000);
do $$ begin
  if (select payment_status from public.bookings) <> 'unpaid' then raise exception 'insert must reset payment status'; end if;
  begin
    update public.bookings set payment_status = 'paid';
    raise exception 'reseller must not mark a booking paid';
  exception when raise_exception then
    if sqlerrm not like 'Only the owner%' then raise; end if;
  end;
end $$;
insert into public.payments (id, booking_id, amount, status) values ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 250000, 'paid');
do $$ begin
  if (select status from public.payments) <> 'pending' then raise exception 'reseller payment must start pending'; end if;
  if (select payment_status from public.bookings) <> 'unpaid' then raise exception 'pending payment must not count'; end if;
  begin
    update public.payments set status = 'paid';
    raise exception 'reseller must not confirm a payment';
  exception when raise_exception then
    if sqlerrm not like 'Only the payment provider%' then raise; end if;
  end;
end $$;
reset role;

-- Reseller B sees nothing of A's.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin
  if (select count(*) from public.clients) <> 0 then raise exception 'B must not see A''s clients'; end if;
  if (select count(*) from public.bookings) <> 0 then raise exception 'B must not see A''s bookings'; end if;
  if (select count(*) from public.payments) <> 0 then raise exception 'B must not see A''s payments'; end if;
  begin
    insert into public.bookings (reseller_id, client_id, package_id, exam_at, price)
      values (auth.uid(), '40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', now(), 1);
    raise exception 'B must not book A''s client';
  exception when raise_exception then
    if sqlerrm not like 'Client does not belong%' then raise; end if;
  end;
end $$;
reset role;

-- The payment provider (service role) confirms payments: status follows automatically.
set local role service_role;
update public.payments set status = 'paid', paid_at = now() where id = '60000000-0000-0000-0000-000000000001';
do $$ begin
  if (select payment_status from public.bookings) <> 'partial' then raise exception 'down payment should make the booking partial'; end if;
end $$;
insert into public.payments (booking_id, amount, status, paid_at) values ('50000000-0000-0000-0000-000000000001', 250000, 'paid', now());
do $$ begin
  if (select payment_status from public.bookings) <> 'paid' then raise exception 'full payment should make the booking paid'; end if;
  if (select amount_paid from public.bookings) <> 500000 then raise exception 'amount_paid should be 500000'; end if;
end $$;
reset role;

-- A client without an account reads only their booking, by token.
select pg_temp.act_as(null);
do $$
declare tok text;
begin
  reset role;
  select public_token into tok from public.bookings;
  set local role anon;
  if (select count(*) from public.get_public_booking(tok)) <> 1 then raise exception 'token should open the booking'; end if;
  if (select payment_status from public.get_public_booking(tok)) <> 'paid' then raise exception 'public page should show paid'; end if;
  if (select count(*) from public.get_public_booking('wrong')) <> 0 then raise exception 'wrong token must show nothing'; end if;
  if (select count(*) from public.bookings) <> 0 then raise exception 'anon must not read bookings'; end if;
end $$;
reset role;

select 'all access checks passed' as result;
rollback;
