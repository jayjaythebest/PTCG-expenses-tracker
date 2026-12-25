# PTCG Expenses Tracker

## Project overview
"J Vault" (the name shown in the UI; the repo and DB still say PTCG) — a personal Pokémon TCG (Pokémon Trading Card Game) expense tracker — log card purchases with prices, categories, and receipt photos, and let a Gemini-powered assistant summarize spending.

## Tech stack
- React 19 + Vite 6 + TypeScript
- Tailwind CSS v4 (via `@tailwindcss/vite`)
- Supabase — Postgres (expense rows) + Storage (receipt images, up to 5MB)
- `@google/genai` — Gemini API for summaries / insights
- `lucide-react`, `motion`, `date-fns`
- Deployed on **Vercel** (auto-deploy from `main`)

## Architecture
```
src/
  App.tsx                 # Top-level routing + layout
  main.tsx                # React entry
  components/
    Dashboard.tsx         # Summary view
    ExpenseForm.tsx       # Create / edit expense (incl. photo upload)
    ExpenseList.tsx       # List + filter
    Login.tsx             # Email/password sign-in — the whole app sits behind it
    Settings.tsx          # 設定 → 公開展示: the public profile page's switches
    public/               # /u/<username>, the public profile page (no sign-in)
    ConfirmDialog.tsx     # In-app replacement for window.confirm()
    Collection.tsx        # 圖庫 container: owner tabs, filters, grid
    collection/           # The pieces Collection.tsx composes
      constants.tsx       #   labels, set-code maps, ItemTypeBadge / Thumb
      formState.ts        #   FormState + formToItem / itemToForm
      CollectionForm.tsx  #   add/edit form + its modal shell (photo scan lives here)
      resolveScan.ts      #   AI read -> authoritative record + art (single AND batch)
      BatchScanModal.tsx  #   批次掃描: one photo of many cards -> review list -> many rows
      CardDetailModal.tsx #   tap-a-card detail sheet
      GalleryImage.tsx    #   tile artwork with its fallback chain
      MergePromptModal.tsx#   "already in the collection — merge?" prompt
  lib/
    supabase.ts           # Supabase client (current source of truth)
    useExpenses.ts        # Data hook
    AuthContext.tsx       # Supabase Auth session -> UserProfile
    apiFetch.ts           # fetch wrapper that attaches the session JWT to /api calls
    fetchTimeout.ts       # fetchWithTimeout — every external request must use it
    collectionValue.ts    # toTwd / estValue / P&L — the one place value math lives
    batchScan.ts          # batch-read clean-up: box IoU dedupe + reading order
    imageCrop.ts          # box_2d -> the crop of one card out of a group photo
    demo.ts               # IS_DEMO / COLLECTION_SOURCE — the public read-only build
    usePublicProfile.ts   # collection_profiles settings (read/write, avatar upload)
    publicFilter.ts       # the public page's filter + search
    utils.ts              # clsx/tw-merge helpers, relativeTime
  types.ts
supabase/
  schema.sql              # DB schema — keep in sync with Supabase project
  auth_lockdown.sql       # RLS + storage policies + allowed_users list
  public_demo.sql         # the ONE anon-readable view, for the demo build
  public_profile.sql      # collection_profiles, collection_items.is_public, avatars bucket
DEMO.md                   # how the public read-only demo is built + deployed
.github/workflows/ci.yml  # lint + test + build on every push / PR
```

Receipts are stored in Supabase Storage; rows in the expenses table reference the storage path. The "add photo later" flow means an expense row can exist without a photo and be patched afterward — never assume the photo field is present.

## Auth & access control
The app is private. `App.tsx` renders `Login` until there is a Supabase session, and every table is guarded by RLS policies that require `authenticated` **and** an email listed in `public.allowed_users`. Public signup is turned off in the Supabase dashboard, so accounts are created by hand.

Granting someone access takes two steps, both in the dashboard: create the user under Authentication → Users, then add their email to `allowed_users`. No SQL or policy edits.

### The public profile page (/u/<username>)
`/u/<username>` is a public, read-only collection page that anyone with the link
can open. `vercel.json` rewrites it to `api/u.ts?format=html`, which injects the
link-preview (OG) tags into `index.html` — crawlers don't run JS — and the SPA
then renders `src/components/public/PublicProfilePage.tsx` outside `AuthProvider`.
The same function serves the page's JSON (`?username=x`) and the 1200×630 share
image (`&format=og`, `@vercel/og` + `sharp`; satori renders PNG/JPEG only and
most stored art is webp, so every picture is re-encoded first).

- **The privacy boundary is `api/_lib/publicProfile.ts`, not the database.**
  `api/u.ts` reads with the service-role key (RLS bypassed); `selectColumns()` is
  the only column list it may query and `toPublicCard()` builds each card from
  named fields. Anon is granted nothing new. `current_value`, `notes`,
  `grading_cert`, `owner` and anything from `expenses` never leave, whatever the
  settings. Adding a field there is a privacy decision; the tests in
  `api/_tests/publicProfile.test.ts` assert the exact key set.
- Settings live in `public.collection_profiles` (one row, `PRIMARY_OWNER`, off by
  default). `show_total_value` covers the total **and** per-card market prices —
  per-card prices alone add up to the total. The public total uses market prices
  only, never the `current_value` fallback the in-app total uses.
- `collection_items.is_public` (default true) hides a card from the grid **and**
  the stats.
- An unknown username and a switched-off page answer the same 404, `no-store`.
  Successes are `s-maxage=60`, so switching the page off takes up to a minute.
- It is the one route under `api/` with no `requireUser`. It spends no AI quota
  and calls no rate-limited price source; keep it that way.
- `SUPABASE_SERVICE_ROLE_KEY` is a sensitive Vercel var: `vercel env pull` brings
  it down empty, so `api/u.ts` can't run against real data locally.

### The public demo build
> Being retired in favour of `/u/<username>`. Until then `collection_public`
> also filters `is_public` and nulls `current_value`, so both public paths obey
> the same rules.

There is a second, read-only face of this app: `npm run build:demo`
(`vite --mode demo`, which defines `VITE_DEMO`) builds a gallery-only version
with no sign-in, deployed as a separate Vercel project off the `demo` branch so
it can be linked from a CV. The switch lives in `vite.config.ts` rather than an
env file on purpose — `.gitignore` excludes `.env*`, so an env file would never
reach Vercel or CI and the flag would be off in the one build that needs it. **Read `DEMO.md` before touching anything
it names.** The short version:

- `src/lib/demo.ts` exports `IS_DEMO`. `App.tsx` returns `DemoApp` (Collection
  only — the expense components are never mounted), and `Collection.tsx` /
  `CardDetailModal.tsx` drop every write control plus the collection's absolute
  total. Per-card market prices stay; they are scraped public market data, while
  the sum is a personal asset figure on a page linked from a CV.
- The demo reads `public.collection_public`, not `collection_items`. That view is
  the single exception to the anon lockdown below, and it exists because RLS
  filters rows but not columns — `purchase_price`, `notes` and `grading_cert`
  come back null, and soft-deleted rows and other owners are filtered out.
- Because the anon key ships in the production bundle too, that view is readable
  by anyone who has loaded the live site. That is the accepted premise, not an
  oversight — so what the view selects *is* the privacy boundary. Widening its
  column list is a privacy decision, not a refactor.

The cron endpoints (`api/weekly-summary.ts`, `api/snapshot-collection.ts`) use the service-role key, which bypasses RLS — tightening policies never breaks them. They authenticate with a `CRON_SECRET` bearer check, because Vercel Cron has no Supabase session.

`api/snapshot-collection.ts` runs once a day (12:00 UTC) and re-prices a **sixth** of the collection, longest-waiting cards first, so every card gets a fresh price about weekly (`api/_lib/refreshPlan.ts`); the value and per-card history snapshots still cover every card daily. Don't go back to pricing everything in one run: Huca returns 429 past ~60 requests/minute, which silently froze most Japanese prices for months. The share grows with the collection; only past ~300 Japanese singles does the 50-lookup cap make the cycle longer than a week, and then a second daily run is needed.

Every other endpoint under `api/` (except `api/u.ts`, above) spends paid AI quota or hits a rate-limited scraping source, and Vercel serves it to anyone who knows the deployment URL. So each one starts with `requireUser` from `api/_lib/auth.ts`, which verifies the caller's Supabase access token and otherwise answers 401. The 401 is sent with `Cache-Control: no-store` — these routes answer successes with `public, s-maxage=…`, and a cached 401 would lock signed-in users out for the whole TTL, so keep the `requireUser` call **above** the `setHeader` lines.

## Setup
Required env vars (see `.env.example`):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `GEMINI_API_KEY` (consumed via `process.env.GEMINI_API_KEY`, injected by `vite.config.ts`)

Local setup:
```bash
npm install
# create .env with the three vars above
npm run dev     # vite on :3000, host 0.0.0.0
```

## Dev / Build / Deploy
- **Dev:** `npm run dev` (port 3000)
- **Typecheck / lint:** `npm run lint` (runs `tsc --noEmit`; there is no ESLint)
- **Test:** `npm test` (`vitest run`)
- **Verify the set catalog:** `npm run verify:sets` (network; not part of `npm test`)
- **Build:** `npm run build` → `dist/`
- **Preview build:** `npm run preview`
- **Deploy:** Pushing to `main` auto-deploys via Vercel — there is no manual deploy step.
- **CI:** `.github/workflows/ci.yml` runs `lint` → `test` → `build` on every push to `main` and every PR. Because `main` *is* production, that workflow is the only automated gate between a typo and a live deploy — don't let it go red.

### Deploy gotchas (bake these in)
- Vercel project env vars **must** include `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Missing either → Supabase client throws and the app shows a blank screen. Verify via `vercel env ls` before merging any change that touches env handling.
- Never *rename* `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` into the un-prefixed forms to satisfy a server-side need — add a second variable instead. Vercel hands every var to the function runtime regardless of prefix, but Vite only inlines `VITE_`-prefixed ones into the bundle, so renaming them white-screens the app on the next deploy.
- Server-side Supabase config resolves through `api/_lib/env.ts`, which falls back to the `VITE_*` pair for the URL. So only `SUPABASE_SERVICE_ROLE_KEY` (RLS bypass, crons) and `CRON_SECRET` / `RESEND_API_KEY` genuinely have to exist as separate vars. When config is absent the endpoints answer **503**, never 401/500 — `requireUser` sends `Auth not configured`, the crons send `Supabase not configured`. Handy check: `curl -H 'Authorization: Bearer x' <deployment>/api/fx` → 401 means the config is healthy, 503 means it isn't.
- `GEMINI_API_KEY` is read at build time by Vite (`define`). Changing the key requires a **redeploy**, not just a config update.
- `NOTIFY_EMAIL_TO` (optional) is where the cron emails go — the weekly summary and the new-set alert both read it via `notifyEmailTo()` in `api/_lib/env.ts`. Unset, it falls back to the address that used to be hardcoded, so leaving it out changes nothing.
- Image upload limit is **5 MB** (raised from earlier default). If changing, update both the client-side validation and the Supabase Storage policy.
- Vercel's Hobby plan allows **12 serverless functions per deployment**, and it counts every `.ts` under `api/` — a test file included. There are 12 endpoints (`api/market.ts` took the last slot, 2026-11-08; on 2026-12-25 `jp-card-image` and `tw-card-image` were merged into `api/card-image.ts?lang=` and `api/u.ts` took the freed slot), so **no slot is free**: a new endpoint must be folded into an existing one as a mode (the way `scan-card` serves `multi`), or something has to go. Tests for `api/` modules therefore live in `api/_tests/`: a `_` prefix is the one thing that stops Vercel treating a path as a function (it is also why `api/_lib/` works). A test dropped next to the endpoint it covers fails the build with `No more than 12 Serverless Functions…`, which reads like a quota problem and isn't — `api/tw-card.test.ts` had silently taken the last slot, so the next one added broke two deploys in a row (2026-09-30).

## Do NOT
- Do **not** reintroduce Firebase. The project was migrated off Firebase → Supabase and the last Firebase config files have been deleted.
- Do **not** commit `.env` or any Supabase service-role key. Only the anon key goes in the client.
- Do **not** write an RLS policy with `using (true)` or one granted `to public`/`to anon`. The anon key ships in the browser bundle, so such a policy hands the table to anyone who opens the site. Guard every policy with `to authenticated` + `public.is_allowed_user()`. The one deliberate exception is `public.collection_public` (`supabase/public_demo.sql`), a column-filtered view granted `select` to anon for the demo build — it is a **view, not a policy**, precisely so the columns can be dropped. Do not add a second one without the same treatment.
- Do **not** "fix" the security advisor's *security definer view* warning on `collection_public` by turning `security_invoker` on. The view runs as its owner on purpose; with invoker rights anon reads zero rows and the demo goes blank.
- Do **not** copy the `DEMO_PUBLIC_FX` escape in `api/fx.ts` into another endpoint. It is safe only because `/api/fx` returns a public exchange rate, spends no quota, and touches no user data.
- Do **not** bypass the 5MB upload cap without also updating the Supabase Storage bucket policy — silent failures will follow.
- Do **not** call an `/api/` endpoint from the client with bare `fetch` — use `apiFetch` (`src/lib/apiFetch.ts`) so the Supabase JWT is attached, or the call comes back 401.
- Do **not** assume an expense row has a photo. The "add photo later" feature means `photo_path` may be null at any time.
- Do **not** manually run `vercel --prod` unless the user explicitly asks; deploys go through `main`.
- Do **not** edit generated files in `dist/`.
- Do **not** hand-edit `src/data/ptcg-products.ts` without running `npm run verify:sets`. A set's `code` must be the code printed on the card and `name` must match the TCGdex ja name *exactly*, because `api/_lib/pricing.ts` resolves the Huca set code by looking the stored set **name** up in TCGdex — a one-character difference doesn't error, it just makes those cards show no price. Set names/codes had silently rotted this way (`s12a` labelled VMAXクライマックス when S12a is VSTARユニバース).
- Do **not** split the catalog into separate ja / zh-tw tables. A set's code is language-independent — all 61 codes shared between the two TCGdex catalogs have identical card counts, i.e. the same set. Only the *name* differs, which is what `nameZh` is for. zh-tw does add ~37 deck/gift-box-only codes and prints a trailing `F` on MEGA sets (`M5F` vs `M5`); those are extra rows and a normalisation rule, not a reason to fork the table (which would double the surface for transcription drift and let the two disagree).

### 批次掃描 (one photo, several cards)
`/api/scan-card` serves **both** reads: the body's `multi: true` swaps the prompt
for one that returns `{cards: [...]}`, with a `box` per card (Gemini `box_2d`,
0–1000). It is one endpoint on purpose — the 12-function ceiling above leaves a
single free slot, and a second endpoint would have to duplicate the per-card
rules and the Huca confirmation, which is precisely the pair that must not drift.
Per-card rules, the set-code canonicalisation and the Huca check are shared in
`finalizeCard`; on the client everything after the read is shared too
(`src/components/collection/resolveScan.ts`), so a card out of a photo of six
resolves exactly like a card photographed alone. The prompt tells the model to
judge each card's set code independently — a batch very often mixes sets (M1L and
M1S in the same shot), and a code carried over from the previous card is a silent
wrong set, wrong art and wrong price.

Nothing is written until the user has reviewed the list: each row shows the crop
of the card it came from beside the artwork that will be stored, and a card
already in the collection offers to merge instead of opening a second row. Only
ticked rows are written, and a row the card database could NOT confirm starts
unticked — those are the reads that need a human look. 逐張放大比對 walks the
cards one at a time with both images full width, because a 48×64 thumbnail
can't settle whether the artwork is really that card.

## Conventions
- Components in `src/components/`, PascalCase filenames.
- Shared hooks / clients in `src/lib/`, camelCase filenames.
- Styling is Tailwind utility classes; avoid adding CSS modules or styled-components.
- Keep Supabase queries co-located in `lib/useExpenses.ts` (or sibling hooks) — do not call `supabase` directly from components.
- Tests are Vitest, co-located as `*.test.ts` next to the module under test (`src/lib/`). They cover the pure logic — value math, set-code normalisation, card-number parsing, merge candidates, fetch timeouts — and deliberately not the React components. Run them with `npm test`.
- Every outbound `fetch` to a third party goes through `fetchWithTimeout` (`src/lib/fetchTimeout.ts`), on the server as well as the client. A hung external source otherwise burns the whole 60s serverless budget and takes the daily snapshot cron down with it. Server files import it as `../src/lib/fetchTimeout.js` (note the `.js`).
- Prefer `ConfirmDialog` over `window.confirm()` for anything destructive, and an inline message over `alert()` for failures.
- When changing `supabase/schema.sql`, also run the change in the Supabase project — the file is documentation of intent, not an auto-migrator.
