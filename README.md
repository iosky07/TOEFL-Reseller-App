# Reseller app

Web app for exam resellers. Resellers book exams for their clients and send each client a private payment link. Clients don't log in: they pay by QRIS and get their invoice from that link. The owner manages services, prices, reseller accounts and exam results.

Built with Next.js (App Router, TypeScript), Tailwind CSS and Supabase (Postgres, Auth, Storage).

## Project status

| Step | Status |
| --- | --- |
| Project setup, database design, login, light/dark theme | Done |
| Reseller pages (booking, clients, dashboard, reports, profile) | Done |
| Owner area and QRIS on the client payment page (simulated) | Done |
| Real QRIS payment gateway | Next, no provider chosen yet |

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

## Optional settings

| Variable | What it does |
| --- | --- |
| `SUPABASE_SECRET_KEY` | Server-only. Lets the owner create reseller accounts from the Reseller page. Never prefix it with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_APP_URL` | The app's public address, used in payment links sent to clients. Defaults to the address in the browser. |
| `NEXT_PUBLIC_SHOP_DOMAIN` | Domain shown in reseller shop links. Defaults to `domainname.com`. |

## Payments (prototype)

There is no payment gateway yet. A reseller creates a QRIS for a client on the booking page. The client opens their private link and sees the QR with a **Simulasikan pembayaran** button. Pressing it marks the payment as paid, and the booking turns Lunas.

Before going live with a real gateway, turn the simulation off:

```sql
update private.settings set simulate_payments = false;
```

The gateway's webhook should then mark payments paid using the service role.

## Database rules

The schema lives in `supabase/migrations`. Row-level security keeps each reseller's clients, bookings and payments private to them. The owner sees everything. Resellers cannot change prices, payment status or exam results; those come from the owner or the payment provider.

Resellers can't set their own price either. When a reseller books, the price comes from the catalog, a promo code is checked on the server, and a session can't take more bookings than its capacity.

A booking's payment status updates itself: when a payment is marked paid, the booking becomes `partial` or `paid` (Lunas) based on the total paid.

The access tests in `supabase/tests/access_rules.sql` run on any Postgres 16. The script creates a throwaway database, applies a small stand-in for Supabase's auth schema and every migration, runs the checks, then drops the database:

```sh
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres npm run test:db
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Type check |
| `npm test` | Unit tests (`tests/`) |
| `npm run test:db` | Database access tests (needs `DATABASE_URL`) |

GitHub Actions runs lint, type check, unit tests, build and the database tests on every pull request (`.github/workflows/ci.yml`).
