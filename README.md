# My Life

A private database for one person's life: a daily journal and to-do list with gratitude, the One Thing ladder (vision, year, month, week and today), goals and a track record, health (Whoop, blood tests, a food and calorie tracker, training), travel built from your booking emails, investments with live prices and charts, photo memories, a timeline, an EO forum workspace, a marketing calendar, and Ask, an assistant that answers questions from your own data. It comes with an iPhone app (`mobile/`) where every section is a native screen.

Next.js 16 · Supabase · Vercel · Claude. You run your own copy on your own accounts; nobody else, including the people who made it, can see your data.

---

## Set it up with an AI agent

This README is a runbook written for an AI coding agent: Claude Code, Codex, Cursor or similar. Open the agent in an empty folder and say:

> Follow the README at https://github.com/dhajdu/my-life and set up My Life for me. Give me the link at the end.

The agent does the work; you sign in to three services when it asks, answer six questions, and approve the costs. Plan on about 45 minutes.

**What you need:** accounts on [GitHub](https://github.com), [Supabase](https://supabase.com) and [Vercel](https://vercel.com). The free plans of all three work to start. Optional: [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) credit for Ask, the review draft, food photos and reading travel emails; a [Whoop](https://developer.whoop.com) developer app; a Google Cloud project for Google Photos.

---

## Runbook for the agent

Work through the steps in order. Run every command from the repository root. Each step ends with a check; do not move on until it passes. Never print secret values back to the operator except where a step says so.

### Step 0: access

Check all three now, together:

```bash
gh auth status
supabase projects list
vercel whoami </dev/null
```

`supabase projects list` may first print "Cannot find project ref. Have you run supabase link?"; that is harmless if the list follows.

Install missing tools with the operator's package manager (`brew install gh supabase/tap/supabase libpq`, `npm i -g vercel`; on a Mac, `libpq` puts `psql` in `$(brew --prefix libpq)/bin`). `supabase login`, `vercel login` and `gh auth login` open a browser, so **ask the operator to run any that fail**, all at once. At the same time, confirm they are happy for you to create a Supabase project and a Vercel project on their accounts, and tell them the names you will use.

Every `vercel` command below ends in `</dev/null`. Without it, the CLI waits for keyboard input forever when an agent runs it.

You also need Node.js 20.9 or later (`node --version`) and `psql` (`psql --version`).

### Step 1: your details

Ask the operator these questions in one message:

1. Your full name, as the app should greet you (for example `Alex Rivera`)
2. The email address you will sign in with. Only this address can ever sign up
3. Your home city, and any other spellings booking emails use (for example `Lisbon, Lisboa`)
4. Your home airport's three-letter code (for example `LIS`)
5. Your time zone (offer the IANA name you think fits, for example `Europe/Lisbon`)
6. Where the data should live. The Supabase region cannot be changed after Step 2, so suggest the pair nearest the operator from the table in `docs/installation.md` ("Where your data lives")

Then create the copy and the settings file:

```bash
gh repo create <their-github-account>/my-life --private --template dhajdu/my-life --clone
cd my-life
cp .env.local.example .env.local
npm ci
```

`.env.local.example` lists every setting with a comment line above it. Fill in the "required" block of `.env.local` from the answers: write the value straight after the `=`, and quote any value with a space or comma in it (`LIFE_OWNER_NAME="Alex Rivera"`). Generate `CRON_SECRET` and `LIFE_INGEST_SECRET` with `openssl rand -hex 32` each. Set `NEXT_PUBLIC_SITE_URL` to `https://<their-github-account>-my-life.vercel.app` for now and correct it in Step 5. Leave the Supabase lines for Step 2.

**Check:** this lists the required settings still empty; only the Supabase ones should remain:

```bash
node -e 'const t=require("fs").readFileSync(".env.local","utf8");const req=t.split("---------------------------------------------------------------- optional")[0];console.log(req.split("\n").filter(l=>/^[A-Z0-9_]+=\s*$/.test(l)).join("\n")||"all required settings filled")'
```

### Step 2: Supabase

```bash
supabase orgs list
DB_PASSWORD=$(openssl rand -hex 24)    # hex, so it needs no escaping in connection strings
supabase projects create my-life --org-id <ORG_ID> --region <the region agreed in Step 1> --db-password "$DB_PASSWORD"
```

Tell the operator the database password once and ask them to save it in their password manager now; Supabase cannot show it again.

Record the project ref and fill in `.env.local`:

- `NEXT_PUBLIC_LIFE_SUPABASE_URL`: `https://<ref>.supabase.co`
- Keys: `supabase projects api-keys --project-ref <ref> --reveal -o json`. Use the `sb_publishable_` key for `NEXT_PUBLIC_LIFE_SUPABASE_PUBLISHABLE_KEY` and the `sb_secret_` key for `LIFE_SUPABASE_SECRET_KEY`. **Without `--reveal` the secret key comes back masked and every request fails with 401.**
- `SUPABASE_DB_URL`: the **session pooler** address, `postgres://postgres.<ref>:<password>@aws-1-<region>.pooler.supabase.com:5432/postgres?sslmode=require`. Some projects are on `aws-0-` instead of `aws-1-`; if one says "tenant not found", try the other. Do not use `db.<ref>.supabase.co`: it is IPv6 only and fails on many networks.

Finally, tell Supabase the site's address, or sign-in links break. If `SUPABASE_ACCESS_TOKEN` is set (a personal token from supabase.com > Account > Access Tokens), do it with the API:

```bash
curl -s -X PATCH "https://api.supabase.com/v1/projects/<ref>/config/auth" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"site_url":"<site url>","uri_allow_list":"<site url>/**,http://localhost:3000/**"}' -o /dev/null -w '%{http_code}\n'
```

`200` means done. Otherwise ask the operator to set it in the dashboard: **Authentication > URL Configuration**, Site URL to the site address, and `<site url>/**` and `http://localhost:3000/**` under Redirect URLs.

### Step 3: the database

Run the three files in order. The last one writes the owner's email into the database, so only that address can sign up:

```bash
set -a; . ./.env.local; set +a
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/00-prereqs.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/01-schema.sql
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -v owner_email="$LIFE_OWNER_EMAIL" -f supabase/02-starter.sql
```

`01-schema.sql` is not safe to run twice. If it stops part way, fix the cause and ask the operator before resetting the database (Supabase dashboard > Database > Reset). `00` and `02` can be run again at any time.

**Check:**

```bash
psql "$SUPABASE_DB_URL" -tAc "select count(*) from pg_tables where schemaname='public'; select count(*) from pg_tables where schemaname='public' and not rowsecurity; select owner_email from public.life_settings"
```

It prints 57 tables, 0 without row security, and the owner's email.

### Step 4: run it locally

```bash
npm run build
npm run dev
```

Open http://localhost:3000. It goes straight to `/life/login`, which greets the operator by first name. Stop the server with Ctrl+C in its own terminal (not a broad `pkill`, which can stop other projects' servers).

### Step 5: Vercel

Your settings live in `.env.local`, which is never committed (`.gitignore` covers `.env*`); Vercel gets them separately. Create the Vercel project; this also connects it to the GitHub copy:

```bash
vercel link --yes --project my-life </dev/null
```

Add every non-empty value from `.env.local` to the project, for production and preview, except `SUPABASE_DB_URL` (only psql uses it):

```bash
grep -E '^[A-Z0-9_]+=' .env.local | while IFS='=' read -r key value; do
  [ "$key" = SUPABASE_DB_URL ] && continue
  value=$(printf '%s' "$value" | sed -E 's/[[:space:]]+#.*$//; s/[[:space:]]+$//; s/^"(.*)"$/\1/')
  [ -z "$value" ] && continue
  # The value arrives on stdin, so no </dev/null here. --force replaces an existing value;
  # the empty "" after preview means all preview branches.
  printf '%s' "$value" | vercel env add "$key" production --force || echo "FAILED production $key"
  printf '%s' "$value" | vercel env add "$key" preview "" --force || echo "FAILED preview $key"
done
vercel env ls </dev/null
```

Every key should appear twice, once for Production and once for Preview.

`vercel.json` ships with the server region set to Washington, D.C. (`iad1`). Before the first push, change `regions` to the Vercel region that matches the Supabase region (see `docs/installation.md`) and commit that change. Then deploy by pushing to GitHub; Vercel builds every push to `main`. Do not use `vercel deploy`.

```bash
git commit --allow-empty -m "First deploy" && git push
```

**Check:** `vercel ls </dev/null` shows a Ready production deployment. If its address differs from `NEXT_PUBLIC_SITE_URL`, correct the value in `.env.local` and Vercel, and the Supabase Site URL from Step 2, then push again.

The free Vercel plan runs scheduled jobs once a day at most; `vercel.json` asks for the Whoop sync every six hours. On the free plan, change its schedule to `0 5 * * *` (daily) before the push.

### Step 6: the owner's account

Ask the operator to open `<site url>/life/login`, choose **Email me a sign-in link instead**, enter their email, click **Send link**, and open the link in the email. That first sign-in creates the account. Then, in **Settings > Profile**, they can set a password for later sign-ins.

Any other address gets "Sign-ups are closed". If the owner's own address is refused, `LIFE_OWNER_EMAIL` and the database setting differ: run the last command of Step 3 again with the right address.

### Step 7: verify and hand over

**Check**, signed in as the owner:

- `/life` shows Today with the One Thing and the to-do list
- `/life/sources` lists the sources (Gmail, Apple Health, Whoop, Google Photos, Lab results, Manual)
- `/life/health` and `/life/travel` load (empty until data arrives)

Report to the operator:

- the live link, and that `/life/login` is where they sign in
- that they should save the database password if they have not
- what is off until it is set up (below): Ask, food by photo, travel from email, Whoop, Apple Health, Google Photos
- where the data lives (the Supabase and Vercel regions)
- the guides in `docs/`

---

## Optional integrations

Add each one's settings to `.env.local` and to Vercel (production and preview), then push to redeploy.

| Feature | What to add |
|---|---|
| Claude: Ask, the monthly review draft, food by photo or description, travel from email | No key. Add credit under AI Gateway in the Vercel dashboard. The deployment signs in with its own Vercel token (Project > Settings > Security, OIDC, on by default). To try it locally: `vercel env pull .env.development.local`, which lasts about 12 hours |
| Whoop (recovery, strain, sleep) | A Whoop developer app with redirect URL `<site url>/life/auth/whoop/callback`; `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET`. Then **Connect Whoop** on the Fitness page |
| Apple Health | The Health Auto Export iPhone app: a REST API automation to `<site url>/api/life/ingest/health`, JSON, aggregated by day, header `Authorization: Bearer <LIFE_INGEST_SECRET>` |
| Gmail (travel bookings) | The Apps Script in `apps-script/`; its README has the steps. Needs Claude (above). It also picks up visas and arrival cards. Optionally its own secret, `LIFE_GMAIL_INGEST_SECRET` |
| Google Photos (Memories) | A Google Cloud OAuth client (web) with the Photos Picker API on and redirect URL `<site url>/life/auth/google/callback`; `GOOGLE_PHOTOS_CLIENT_ID`, `GOOGLE_PHOTOS_CLIENT_SECRET`. Then import from the Memories page |
| Investments | Nothing to set up for prices. Add what you own and watch by asking your agent: [Investments guide](docs/investments.md). Phone alerts need a paid Vercel plan and your own build of the iPhone app. `COINGECKO_API_KEY` is optional |
| An MCP assistant | `LIFE_ASSISTANT_TOKEN` (32 characters or more); point the assistant at `<site url>/api/life/mcp` with that bearer token. It can read the journal, trips and goals and add to-dos and weight, nothing else |

Blood tests come in by script: `node --experimental-strip-types scripts/life/import-lab.ts <panel.json>` (the file's header shows the format). Check the units of the nine tracked markers in `supabase/02-starter.sql` match your lab first.

## Practice install with sample data

To look around before using it for real, do a separate install (its own Supabase project), sign in once as its owner, then load a made-up person's data:

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/demo/demo-data.sql
```

It fills a week of journal, goals, three months of health readings, a blood panel, three trips, a timeline and a monthly review for Alex Rivera in Lisbon. Set `LIFE_OWNER_NAME="Alex Rivera"`, `LIFE_HOME_CITY=Lisbon`, `HOME_AIRPORT=LIS` and `LIFE_TIME_ZONE=Europe/Lisbon` on that install to match. Never load it into your real one.

## Updating later

New versions are published to this repo as releases (watch the repo, Releases only, to hear about them). To take one, ask your agent:

> Update my My Life install from https://github.com/dhajdu/my-life, following "Updating later" in its README.

The steps:

1. Merge it into your copy: `git remote add upstream https://github.com/dhajdu/my-life` (once), then `git fetch upstream && git merge upstream/main`. Push; Vercel redeploys.
2. Apply each new file in `supabase/upgrades/` once, in number order: `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/upgrades/<file>`.
3. Run `supabase/02-starter.sql` again with your `owner_email` (Step 3). It is safe to rerun and adds any new starter rows.
4. Check: sign in, open a page the release notes name, and look for errors.

## Guides

- [Installation guide](docs/installation.md): the long version of the steps above, for people: accounts and costs, where the data lives, each integration, and troubleshooting.
- [Investments guide](docs/investments.md): adding what you own and watch, charts, and phone alerts.
- [Maintenance guide](docs/maintenance.md): keeping it running: backups, updates, keys, costs and security.

## For developers

`AGENTS.md` is the guide for changing the code. Before merging a change, run `npm run lint` and `npm run build`.

## Licence

PolyForm Internal Use 1.0.0 (see `LICENSE`). You may run and change My Life for your own life. You may not sell it, host it for other people, or redistribute it. This is not open source.

My Life is made by Dave Hajdu. Questions, or a commercial licence for any other use: [dave@edge8.co](mailto:dave@edge8.co).
