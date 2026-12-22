-- Fixes from the Supabase security advisor.

-- Pin search_path on trigger functions (they already use schema-qualified names).
alter function public.set_updated_at() set search_path = '';
alter function public.guard_profile_update() set search_path = '';
alter function public.guard_booking_write() set search_path = '';
alter function public.guard_payment_write() set search_path = '';

-- Role checks are only needed by signed-in users' policies, never by visitors.
revoke all on function public.is_owner() from public, anon;
revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_owner() to authenticated, service_role;
grant execute on function public.is_active_user() to authenticated, service_role;

-- The client payment page is the only function visitors may call.
revoke all on function public.get_public_booking(text) from authenticated;
