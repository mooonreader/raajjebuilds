# RaajjeBuilds

See what Raajje is building. Apps and websites made by Maldivians, launched every Friday and ranked by public votes.

- `app/` pages, `components/` parts of pages, `lib/` shared code, `lib/i18n/` all wording (English live, Dhivehi draft off)
- `supabase/migrations/` the database: tables, voting rules, weekly closing, badges, admin
- `tests/` automatic checks. They only run against a local test database.

## Run it locally
1. `npm install`, then `npx supabase start` (needs Docker)
2. Copy `.env.example` to `.env.local` and fill in the local values it prints
3. `npm run dev`. For tests: `./scripts/serve-local.sh && npm test`

Voting rules live in the database, so changing a page can never weaken them.
