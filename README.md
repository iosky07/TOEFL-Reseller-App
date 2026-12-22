# Reseller app

Web app for exam resellers. Resellers book exams for their clients and send each client a private payment link. Clients don't log in: they pay by QRIS and get their invoice from that link. The owner manages services, prices, reseller accounts and exam results.

Built with Next.js (App Router, TypeScript), Tailwind CSS and Supabase (Postgres, Auth, Storage).

## Project status

| Step | Status |
| --- | --- |
| Project setup, database design, login, light/dark theme | Done |
| Reseller pages (booking, clients, dashboard, reports, profile) | Done |
| Owner area and QRIS on the client payment page | Next |
| Real QRIS payment gateway | Last step, no provider chosen yet |

## Run it locally

1. Install Node.js 22 or newer, then run `npm install`.
2. Create a Supabase project and copy `.env.example` to `.env.local`. Fill in the project URL and publishable key from **Project Settings > API**.
3. Apply the database schema. Either paste `supabase/migrations/*.sql` into the Supabase SQL editor in order, or use the Supabase CLI: `npx supabase link` then `npx supabase db push`.
4. Optional: load the starter catalog in `supabase/seed.sql`.
5. Run `npm run dev` and open http://localhost:3000.

Without the Supabase keys the app still starts, but the login page shows that the database isn't connected.

## Accounts

There is no public sign-up. Create users in Supabase under **Authentication > Users** (invite or add user). Each new user becomes a reseller automatically.

To make the first owner, run this once in the SQL editor:

```sql
update public.profiles set role = 'owner'
where id = (select id from auth.users where email = 'owner@example.com');
```

## Database rules

The schema lives in `supabase/migrations`. Row-level security keeps each reseller's clients, bookings and payments private to them. The owner sees everything. Resellers cannot change prices, payment status or exam results; those come from the owner or the payment provider.

Resellers can't set their own price either. When a reseller books, the price comes from the catalog, a promo code is checked on the server, and a session can't take more bookings than its capacity.

A booking's payment status updates itself: when a payment is marked paid, the booking becomes `partial` or `paid` (Lunas) based on the total paid.

The access tests in `supabase/tests/access_rules.sql` run against any Postgres with the migrations applied. They end with a rollback, so they leave no data behind:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/access_rules.sql
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type check |
