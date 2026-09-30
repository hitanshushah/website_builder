# Merge Projects Board into website_builder — Design

Date: 2026-09-30
Status: Approved (user-reviewed, pending final read-through)

## Goal

Delete the separate Projects Board product (domain dies). Move all its user-facing
controls into website_builder. website_builder becomes sole owner of the shared
`projectsdashboard` database and the only content-management surface.

## Decisions (user-confirmed)

- Public profile pages at projectsboard.live die with the domain. No port of
  `public_url`, `share_profile`, or custom profile subdomain routing.
- User-facing controls only. No admin functionality (board had none anyway).
- project_dashboard repo/app: user handles retirement manually. Not in scope.
- Documents (resume, cover letter, other) get a full port.
- Drag-reorder ported; controls project order on the built website.
- Full dashboard port: search, filters, sort, Hidden/Public tabs, CRUD.
- 8 per-project preview toggles ported; templates must respect them.
- UI placement: new top-level "Projects" page in navbar.

## Architecture

```
Before:  website_builder ──reads──► projectsdashboard DB ◄──writes── project_dashboard
After:   website_builder ◄──reads+writes──► projectsdashboard DB (sole owner)
```

- No new tables, no data migration. All tables already exist in the shared DB.
- DB ownership of these tables transfers to website_builder (dbmate migrations
  going forward): `projects`, `project_settings`, `status`, `categories`,
  `tags`/`taggables`, `links`, `link_types`, `assets`, `asset_types`,
  `profiles` (website_builder migrations already alter `profiles`).
- Seeded data (6 statuses, 4 link_types, 4 asset_types) stays untouched.
- No new migration needed on day one. Add one only if schema changes.

## Visibility model merge

- Board: `is_public` + `sorting_order` (public page). website_builder already
  added `hide_on_website` (built website).
- Merge: `hide_on_website` is the single visibility switch. Hidden/Public tabs
  on /projects map to it. `is_public` column stays in DB, ignored going forward.
- `sorting_order` repurposed as website template order. Reorder dialog writes
  it; `getPublicWebsiteData` orders projects by it.

## What dies with domain

- `public_url`, `share_profile` toggle, public profile page, custom profile
  subdomain routing, navbar domain menu, "Preview Public URL" button.
- Replacement: "Preview Website" button on /projects links to existing
  `/preview/<template>` page.

## Auth

Unchanged. Authentik headers, global middleware already `firstOrCreate`s user +
profile for every user. No auth code in handlers (except admin/, existing).

## File storage

Unchanged: same MinIO bucket `projectsdashboard`. `upload.post.ts` extended:

- Accepted types per upload context (board's exact accept lists ported):
  project assets: image/*, .pdf, .doc, .docx, .xls, .xlsx, .zip, .rar,
  .mp4, .avi, .mov; profile documents: .pdf, .doc, .docx, .txt, images,
  .svg, .mp4, .avi, .mov; photo: jpg/jpeg/png/gif
- Folder mapping images/videos/documents/others by detected type
- Size limits enforced server-side: project files 100MB, docs 10MB, photo 5MB

## Backend API

Conventions followed: raw SQL in `server/db/*.ts`, handlers
`server/api/<resource>.<method>.ts`, manual `createError` validation, re-throw
`error.statusCode` before 500, no auth checks in handlers.

### New endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/statuses` | active statuses for project form |
| `POST /api/projects` | create: name, description, category (get-or-create by key), start/end dates, status, tags, technologies, links, assets, 8 preview settings |
| `PUT /api/projects` | update: link delete-and-recreate, asset diff-delete from MinIO (ported board logic) |
| `DELETE /api/projects` | soft delete (board behavior; no MinIO purge) |
| `POST /api/projects/update-sorting-orders` | `{project_ids}` reorder, ownership check |
| `POST /api/profile` | update profile: name, designation, bio, street, city, province, country, links diff-sync, photo upload, documents |
| `DELETE /api/profile/photo` | remove profile photo + MinIO object |
| `DELETE /api/profile/assets` | delete document/file + MinIO object |
| `DELETE /api/profile/links` | delete link |

### Existing endpoints reused

- `GET /api/projectsboard` — already returns projects + settings + links +
  assets + technologies + userProfile + categories. Dashboard filters/sort run
  client-side over this payload (per-user scale).
- `POST /api/projects.toggle` — hide_on_website toggle, exists.
- `POST /api/upload` — extended as above.

Endpoint path `/api/projectsboard` kept to avoid touching every caller.
Rename deferred (zero functional gain).

### DB layer (`server/db/`)

- New `projects.ts` writes: `createProject`, `updateProject`, `deleteProject`,
  `updateSortingOrders` — SQL port of Laravel controller logic: category
  get-or-create by key, tags/technologies stored as JSON-in-tag-row (board's
  custom Tag scheme), links deleted-and-recreated, asset diff-delete.
- New `profile.ts` writes: `updateProfile`, `syncProfileLinks`,
  `removeProfilePhoto`, `removeProfileAsset`, `removeProfileLink`.
- `getProjectsBoardData.ts`: add `ORDER BY sorting_order` on projects; project
  rows must carry `status` (name + key) and `category` (name + key) objects —
  add subqueries if missing (board SQL already joined both); public variant
  filters `hide_on_website = FALSE`.
- `linkprojectsboard.txt` deleted (exploration SQL; logic lives in
  `getProjectsBoardData.ts`).

### Validation

- Client: zod schemas in forms (existing pattern).
- Server: manual checks — name required, end >= start, URL format, file size
  limits (photo 5MB, docs 10MB, project files 100MB).

## Frontend UI

Design language: existing patterns only — hand-rolled fixed-overlay modals,
@nuxt/ui components, dark-mode class pairs, ActionButtons, DeleteConfirmModal,
toast notifications, zod validation.

### New page `/projects`

`app/pages/projects.vue` — port of board's Home.vue in website_builder language.
Navbar gains "Projects" button after Dashboard.

- Header: "Manage Projects" + `[Preview Website]` (`/preview/<template>`) +
  `[New Project]`
- Search input (300ms debounce) + Filters toggle (category/status/technology
  multi-chips) + Sort select (6 board sort options)
- Tabs: Hidden / Public with counts. Public = `hide_on_website = false`
- Project card grid: name, category + status chips, description, tag chips,
  media thumbnail + existing image-modal/UCarousel pattern, technologies,
  dates, document chips, github/demo link buttons
- Per-card actions: visibility switch, edit, delete confirm, gear
  (Preview Settings dialog with 8 toggles)
- Reorder button + drag-reorder dialog (port of ProjectReorder; adds
  `vuedraggable` dependency). Reorders public (non-hidden) projects only —
  those are what the website shows
- Empty states matching existing section pattern

### Forms (fixed-overlay pattern, `max-w-4xl` for projects)

- `ProjectsForm.vue` / `ProjectsEditForm.vue` — field groups ported from
  CreateProject/EditProject: name, category (creatable combobox), description,
  dates (UPopover+UCalendar), status, tags + technologies (chips), links
  (quick-add Github/Demo + custom), assets (drag-drop zone, 100MB, per-file
  chips, preview, remove). PreviewSettings dialog included.
- Live Preview column dropped — templates differ per user; `/preview` page
  covers it.
- `ProfileForm.vue` — photo (upload/change/remove, 5MB), name, designation,
  bio, street/city/province/country, links (LinkedIn/GitHub/Portfolio
  quick-add + custom), documents (Resume, Cover Letter, Other cards, 10MB).
  Port of EditProfile in existing form language.

### Dashboard changes (`index.vue`, YourContent.vue)

- `UserInfo.vue`: edit button opens `ProfileForm`. Documents get delete
  buttons. "Go to Projects Board" links removed.
- `Projects.vue` section: display-only; full management on /projects page.
- `addItem('projects')` on accordion routes to `/projects`.
- `ProjectsBoardModal.vue` + `ProjectsBoardInfoModal.vue` deleted.
- `Technologies.vue` section: display-only; tech list derives from projects
  (board behavior).

### Types

`app/types/index.ts`: add `Status`, `LinkType`, `AssetType`,
`ProjectFormState`; extend `Project` with status/category objects if missing.

## Templates respect preview toggles

- `getPublicWebsiteData` attaches `settings` per project (already does).
- `processTemplateData` keeps settings on projects.
- Each of 6 templates (Astra, Orion, Nebula, Zenith, Nova, Titan) gates its
  project-render sections on `project.settings?.showX` — description,
  category, status, dates, tags, technologies, links, assets. Default true
  when settings missing.
- Project order comes from `sorting_order` (backend).

## Cleanup (board traces removed)

- Delete `ProjectsBoardModal.vue`, `ProjectsBoardInfoModal.vue`.
- Strip `admin.projectsboard.live` references from `UserInfo.vue`,
  `YourContent.vue`, `Projects.vue`.
- `nuxt.config.ts`: drop `projectsboardDomain` public config.
- `.env`, `.env.example`, `.env.prod`: drop `PROJECTS_BOARD_DOMAIN`.
- `useTemplateData.ts`: drop `projects_board_url` construction + share logic.
- Delete `linkprojectsboard.txt`.
- `is_public` no longer read anywhere.

## Testing

- Integration: `server/db/projects.ts` + `profile.ts` — create/update with
  category get-or-create, link recreate, asset diff, sorting reorder,
  visibility toggle.
- API handlers: 400 validation, ownership checks, delete flows.
- Frontend: zod schema validation, card rendering with settings gating,
  reorder dialog save.
- E2E (Playwright): create project → appears on website preview respecting
  toggles; profile edit → documents appear on built website.
- Coverage: new code only, ≥80% per global standard.

## Delivery order

1. Backend: db functions + endpoints + upload extension
2. Frontend: /projects page + forms + dashboard edits
3. Templates: settings gating + sorting order
4. Cleanup: remove board traces
5. Tests alongside each step

## Out of scope

- project_dashboard repo/containers retirement (user handles manually)
- Renaming `/api/projectsboard` endpoint
- Any public profile page replacement
- Admin functionality (board had none)
