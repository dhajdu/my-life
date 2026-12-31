# My Life: guide for AI coding agents

This file is for Claude Code, Codex, Cursor or any other coding agent working in this repository. To **install** My Life, follow `README.md` from the top. This file is for **changing** it afterwards.

My Life is a Next.js 16 App Router application for one person: a private life database under `/life`. Stack: TypeScript, React 19, Tailwind v4, Supabase (Postgres, Auth, Storage), Claude (through Vercel AI Gateway, `src/lib/life/claude.ts`), Vercel.

## Start here

- This is Next.js 16. Before changing framework behaviour, read the guide in `node_modules/next/dist/docs/`. `cookies()` and `headers()` are async, and the route guard is `src/proxy.ts`, not `middleware.ts`.
- The owner's identity and home (name, home city, home airport, time zone) come from environment variables through `src/lib/life/profile.ts`. Never hardcode a name, place, airport or time zone; read it from there. Those variables are server-side only, so client components get the values as props.
- Work on a branch. Run the checks below before merging.

## Checks

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Map

- `src/app/life/`: the app's pages (`(app)/` behind sign-in), `login/`, and the OAuth routes in `auth/`
- `src/app/api/life/`: Ask, the ingest endpoints (Gmail, Apple Health), the cron jobs (Whoop, monthly review, prices), the MCP endpoint, file and photo routes
- `src/components/life/`: the UI, grouped by area (`travel/`, `health/`, `goals/`, `focus/`, `journal/`, `investments/`)
- `src/lib/life/`: data access and logic. `profile.ts` (owner and home), `metrics.ts` (dates, periods, metrics), `trips.ts` and `extract/` (travel), `review.ts` (monthly review), `investments.ts`, `prices.ts` and `candles.ts` (investments), `ask/` (the Ask assistant), `assistant/` (MCP tools)
- `src/lib/life/supabase-admin.ts`: server-only client with the secret key; it bypasses row-level security
- `src/proxy.ts`: session refresh and the sign-in redirect for `/life`
- `supabase/`: `00-prereqs.sql`, `01-schema.sql`, `02-starter.sql` build a new database; `demo/` holds sample data; `upgrades/` holds changes for existing installs
- `apps-script/`: the Gmail sweep that sends travel emails to `/api/life/ingest`
- `scripts/life/`: one-off importers (Whoop CSV, lab panels) and the trip rebuild
- `docs/`: `installation.md`, `maintenance.md` and `investments.md` (how to add and change holdings). Keep them in step when you change setup, settings or scheduled jobs

## Authorization

There is one owner. `public.life_settings.owner_email` is the only address the database lets sign up, and `LIFE_OWNER_EMAIL` is the app-side check; they must match.

- Pages, layouts and server actions call `requireOwner()` (or `getOwnerContext()`) before reading or writing. Route protection in `proxy.ts` is not enough.
- Machine callers (cron, Apps Script, Health Auto Export) use a bearer secret checked by `hasSecret()`.
- Server code with the secret key bypasses row-level security, so a missing check exposes everything.
- Never import server-only modules into client components.

## Database

- Row-level security stays on for every table. Owner tables carry `owner_id` and an owner-only policy.
- Ask reads through the `life_reader` role and only the tables granted to it; the MCP assistant runs as `life_assistant` with its own short list. Do not grant either role `logins`, `addresses`, `entry_documents`, `integrations`, `holdings` or `holding_changes`, or execute on `login_password_reveal`.
- Holdings change only through `holding_change()`, which writes the history too. Never put real holdings in a file or a migration.
- Security-definer functions set a locked `search_path` and revoke default execute.
- To change the database, add a numbered file to `supabase/upgrades/` (for example `001_add_mood.sql`), keep it additive and safe to run twice, and apply it to your project with psql.
- When a table Ask should know about changes, update `src/lib/life/ask/schema.ts`.

## Writing style

- Plain English. No em dashes. No full stops at the end of headings or titles.
- Tokens and components live in `src/app/life/life.css`.
