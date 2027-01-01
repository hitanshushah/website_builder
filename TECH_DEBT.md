# TECH_DEBT

## API handlers trust `userId` from the request body (cross-user writes)

- File/area: `server/api/*.ts` (projects, profile, education, certifications,
  publications, achievements, contact-details, website-url, stripe checkout, ...)
- Issue: handlers read `userId` from the JSON body instead of resolving it from
  the Authentik identity (`x-username` / `x-authentik-email` headers set by
  Caddy). Any signed-in user can send another user's id and create, edit or
  delete that user's data. Ownership checks (`WHERE user_id = $2`) compare
  against the same attacker-supplied id, so they do not help.
- Risk: high (multi-user product; any authenticated account can modify others)
- Effort: medium (one server util `requireUser(event)` that maps headers to the
  users row; replace body `userId` in every handler; tests per handler)
- Deferred because: pre-existing app-wide pattern, not introduced by the
  projects-board merge; needs its own focused change.
- Tracked in: none

## Multi-statement project/profile writes run without transactions

- File/area: `server/db/projects.ts`, `server/db/profile.ts`
- Issue: `createProject`/`updateProject`/`updateProfile` execute 9-17 sequential
  SQL statements with no transaction. Mid-sequence failure leaves a project
  without settings/tags/links or a half-updated project. The board (Laravel)
  wrapped these in `DB::beginTransaction()`/commit/rollback.
- Risk: low (single-user dashboard, no concurrency; states recoverable by a
  subsequent edit)
- Effort: small (transaction helper in `server/db/db.ts` exposing a
  `withTransaction` wrapper around a single client)
- Deferred because: `server/db/db.ts` exposes only `query` (one connection per
  call) and is a protected pre-existing dirty file during the merge work.
- Tracked in: none

## `syncAssets` compares by full URL string

- File/area: `server/db/projects.ts`
- Issue: asset diff-delete compares stored `filename` (full URL) against the
  submitted URL list; board compared by asset id. A URL round-trip mismatch
  would delete the MinIO object for an asset the client intends to keep.
- Risk: low (`getAllProjects` returns the exact stored URL)
- Effort: small (compare by asset id once assets carry ids through the form)
- Deferred because: brief-mandated; low risk given single source of URLs.
- Tracked in: none

## Possible duplicate asset rows in live DB (pre-dedup writes)

- File/area: `projects.assets` table
- Issue: before the `syncAssets` dedup fix, every project PUT (incl. preview-
  settings toggles) re-inserted all submitted assets. If any settings toggle
  was exercised against a live DB, duplicate rows exist. They are invisible
  to the UI (identical URLs) but deleting one row hard-deletes the shared
  MinIO object and breaks its twin.
- Risk: low (fix shipped before any production deployment; dev-only window)
- Effort: small (one-off SQL: delete duplicate assets keeping MIN(id) per
  (assetable_id, filename))
- Deferred because: no confirmed live-DB exposure; do it before first prod use.
- Tracked in: none

## Reorder renumbers only the visible subset (hidden projects collide)

- File/area: `app/components/projects/ProjectsDashboard.vue` (`saveOrder`),
  `server/db/projects.ts` (`updateSortingOrders`)
- Issue: `saveOrder` posts only the filtered (visible) project ids, and
  `updateSortingOrders` renumbers that subset 0..k-1. Hidden projects keep
  their old `sorting_order` values, so they collide with the renumbered visible
  ones and the order scrambles once a project is un-hidden. Same when an
  active search/filter narrows the visible set — the Reorder button is not
  gated on filters being clear, and the scramble shows as soon as the filter
  is cleared. The board reordered the full set.
- Risk: low (single user, short list, recoverable by re-dragging)
- Effort: small (send the full id set from server-side project data instead of
  the visible subset)
- Deferred because: transient, user-recoverable misordering only.
- Tracked in: none

## `nuxt-nodemailer` caret range no longer resolves to a compatible nodemailer

- File/area: `package.json` (`nodemailer: ^6.10.1`, `nuxt-nodemailer: ^1.1.2`)
- Issue: `^1.1.2` now resolves to nuxt-nodemailer 1.1.4, which declares a peer
  dependency on `nodemailer ^7.0.6`; against the pinned `nodemailer ^6.10.1` a
  lockfile-less `npm install` fails with ERESOLVE. The committed
  `package-lock.json` pins the pre-merge pair (nodemailer 6.10.1,
  nuxt-nodemailer 1.1.2, peer `nodemailer ^6.9.13`), so normal installs are
  unaffected. Pre-existing (not branch-introduced): the `nodemailer` config
  block still holds placeholder SMTP values (mailtrap host, `pass: ''`).
- Risk: low (only bites on a deleted lockfile or `npm update`)
- Effort: small (upgrade nodemailer to ^7 and re-test the contact routes, or
  pin `nuxt-nodemailer` to exactly `1.1.2`)
- Deferred because: bumping nodemailer is an unrequested dependency upgrade;
  this branch restored the pre-merge working state instead.
- Tracked in: none
