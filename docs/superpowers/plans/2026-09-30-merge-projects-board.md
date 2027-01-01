# Merge Projects Board into website_builder — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move all Projects Board user-facing features (projects CRUD, profile edit, documents, technologies, reorder, dashboard filters) into website_builder, which becomes sole owner of the shared `projectsdashboard` DB.

**Architecture:** website_builder keeps its existing patterns — raw SQL behind `server/db/*.ts` helpers, `server/api/<resource>.<method>.ts` handlers with manual `createError` validation, hand-rolled fixed-overlay forms with zod client validation, @nuxt/ui components. New `/projects` page gets the full board dashboard; profile editing lands in a `ProfileForm` overlay from the existing UserInfo section. No new tables, no data migration.

**Tech Stack:** Nuxt 4, Vue 3.5, Pinia 3, @nuxt/ui v4, zod 4, pg (raw SQL), MinIO, vitest (new), @vue/test-utils (new), happy-dom (new), vuedraggable (new).

**Spec:** `docs/superpowers/specs/2026-09-30-merge-projects-board-design.md`

## Global Constraints

- Repo root: `/Users/hitanshushah/Desktop/Projects/website_builder` (all paths relative unless noted)
- Working tree has PRE-EXISTING uncommitted changes: `nuxt.config.ts`, `package.json`, `package-lock.json`, `server/db/db.ts`. Preserve them. Never revert or reset. Do not run `git stash` or `git checkout -- <file>`.
- Port source for board logic (read-only reference): `/Users/hitanshushah/Desktop/Projects/project_dashboard` — controllers `app/Http/Controllers/ProjectController.php`, `ProfileController.php`; Vue pages `resources/js/Pages/Home.vue`, `CreateProject.vue`, `EditProject.vue`, `EditProfile.vue`; components `resources/js/Components/ProjectCard.vue`, `ProjectReorder.vue`, `SearchFilters.vue`, `PreviewSettings.vue`, `resources/js/lib/projectUtils.ts`. NEVER modify files in that repo.
- Never commit without explicit approval. Commit messages: `type(scope): message` — e.g. `feat(projects): add create/update db layer`.
- New code coverage target ≥80% (global standard). Tests: vitest. No arbitrary sleeps, no timing hacks, no testing implementation details beyond what tasks specify.
- DB tables already exist (created by Laravel side): `projects`, `project_settings`, `status` (singular), `categories`, `tags`, `taggables`, `links`, `link_types`, `assets`, `asset_types`, `profiles`. Do NOT create migration for them. Do NOT create `skill_categories`-style duplicates — `categories` table (project categories) and `skill_categories` (skills) are DIFFERENT tables, both exist.
- Existing db files use `import { query } from './db'` and plain parameterized SQL. Follow that. MinIO access via `server/minio/client.ts`.
- `tags` table stores board-style JSON: one row per project per type (`type` = 'tag' | 'technology'), JSON arrays encoded into `name`/`slug` columns (`json_encode($arr)` = JSON.stringify), plus `user_id`, `project_id`, `order_column`. `taggables` links tag row to project via morph (`taggable_type = 'App\\Models\\Project'`).
- `assets.filename` stores the FULL public MinIO URL (board convention). Object key = `{username}/{assetTypeKey}/{timestamp}_{originalName}`.
- Soft deletes: `projects` uses `deleted_at IS NULL` checks (board). `links`/`assets` rows are hard-deleted by update diff logic.
- Never touch `is_public` going forward (dead column, stays in DB). Visibility = `hide_on_website`.

---

### Task 1: Test infrastructure (vitest)

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`

**Interfaces:**
- Produces: `npm test` script; vitest resolves `~` alias (Nuxt convention: `~` = `app/`) and picks up tests under `tests/`.

- [ ] **Step 1: Add dev dependencies + test script**

`package.json` — add to `scripts`:
```json
"test": "vitest run",
"test:watch": "vitest"
```
Add to `devDependencies` (keep everything else; exact versions via npm install in next step):
```json
"vitest": "^2.1.9",
"@vue/test-utils": "^2.4.6",
"happy-dom": "^15.11.7",
"@vitest/coverage-v8": "^2.1.9"
```

- [ ] **Step 2: Install**

Run: `npm install`
Expected: exits 0. `package-lock.json` updates (pre-existing dirty state preserved — it will show as modified; fine).

- [ ] **Step 3: Create vitest.config.ts**

```ts
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'server/db/projects.ts',
        'server/db/profile.ts',
        'server/utils/uploadRules.ts',
        'app/composables/useProjectFilters.ts',
      ],
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 80 },
    },
  },
})
```

- [ ] **Step 4: Smoke test**

Create `tests/smoke.test.ts`:
```ts
import { describe, it, expect } from 'vitest'

describe('smoke', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2)
  })
})
```
Run: `npm test`
Expected: 1 test passes, exit 0.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json vitest.config.ts tests/smoke.test.ts
git commit -m "test: add vitest infrastructure"
```

---

### Task 2: Extend types

**Files:**
- Modify: `app/types/index.ts`

**Interfaces:**
- Produces: `ProjectInput`, `ProjectAssetInput`, `ProjectLinkInput`, `PreviewSettingsInput`, `ProfileUpdateInput` (used by Tasks 3, 4, 6, 7, 10, 11).

- [ ] **Step 1: Append interfaces to app/types/index.ts**

Append after the existing `Status` interface (keep existing code untouched):

```ts
export interface ProjectLinkInput {
  title: string
  url: string
}

export interface ProjectAssetInput {
  url: string
  display_name: string
  size: number
  mime_type: string
  type: string // asset type key: images | videos | documents | others
}

export interface PreviewSettingsInput {
  showDescription: boolean
  showCategory: boolean
  showStatus: boolean
  showDates: boolean
  showTags: boolean
  showTechnologies: boolean
  showLinks: boolean
  showAssets: boolean
}

export interface ProjectInput {
  userId: number
  name: string
  description?: string
  categoryName?: string
  startDate?: string | null
  endDate?: string | null
  statusKey: string
  tags: string[]
  technologies: string[]
  links: ProjectLinkInput[]
  assets: ProjectAssetInput[]
  settings: PreviewSettingsInput
}

export interface ProfileUpdateInput {
  profileId: number
  name?: string
  designation?: string
  bio?: string
  street?: string
  city?: string
  province?: string
  country?: string
  photoUrl?: string
  links: ProjectLinkInput[]
  documents: ProjectAssetInput[]
}
```

- [ ] **Step 2: Verify build**

Run: `npx nuxi typecheck 2>&1 | tail -5` — if `nuxi typecheck` unavailable, run `npm run build 2>&1 | tail -5`
Expected: no new type errors (existing errors, if any pre-exist, are not in scope).

- [ ] **Step 3: Commit**

```bash
git add app/types/index.ts
git commit -m "feat(types): add project/profile input interfaces"
```

---

### Task 3: server/db/projects.ts — project CRUD + sorting

**Files:**
- Modify: `server/db/projects.ts` (append; keep existing `toggleHideOnWebsite`)
- Create: `tests/unit/db/projects.test.ts`

**Interfaces:**
- Consumes: `query` from `./db`; `deleteFile` from `../minio/client` (added in Task 5 — mock in tests); types from Task 2.
- Produces: `getActiveStatuses(): Promise<Status[]>`, `getAllProjects(userId: number): Promise<Project[]>`, `createProject(input: ProjectInput): Promise<Project>`, `updateProject(projectId: number, input: ProjectInput): Promise<Project>`, `deleteProject(projectId: number, userId: number): Promise<void>`, `updateSortingOrders(userId: number, projectIds: number[]): Promise<void>`.

Helpers (module-private, tested indirectly):
- `slugify(name: string): string` — lowercase, non-alphanumerics → '-', collapse multiple '-', trim.
- `determineLinkType(title: string): string` — port of board `determineLinkType`: title lowercased contains 'github' → 'github'; 'linkedin' → 'linkedin'; 'demo' | 'live' | 'project' → 'liveurl'; else 'portfolio'.
- `determineAssetType(filename: string, mimeType: string): string` — port of board `determineAssetType`: extension in jpg,jpeg,png,gif,svg,webp → 'images'; mp4,avi,mov,quicktime → 'videos'; pdf,doc,docx,xls,xlsx,txt → 'documents'; else 'others'.
- `getOrCreateProjectCategory(userId: number, name: string): Promise<number>` — `INSERT INTO categories (name, key, user_id) VALUES ($1, $2, $3) ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name RETURNING id` (key = slugify(name)).
- `getOrCreateLinkTypeId(key: string, name: string)` — link_types seeded rows exist; `SELECT id FROM link_types WHERE key = $1`; if missing, `INSERT INTO link_types (name, key) VALUES ($2, $1) RETURNING id`.
- `getAssetTypeId(key: string, name: string)` — same pattern on asset_types.
- `syncTags(userId: number, projectId: number, type: 'tag' | 'technology', values: string[])` — delete existing row(s): `DELETE FROM tags WHERE project_id = $1 AND user_id = $2 AND type = $3`; if values non-empty: `INSERT INTO tags (name, slug, type, order_column, user_id, project_id) VALUES ($1, $1, $3, 1, $2, $4) RETURNING id` with `name = JSON.stringify(values)`, then `INSERT INTO taggables (tag_id, taggable_id, taggable_type) VALUES ($1, $2, 'App\\Models\\Project')`.
- `syncLinks(userId: number, projectId: number, links: ProjectLinkInput[])` — `DELETE FROM links WHERE linkable_id = $1 AND linkable_type = 'App\\Models\\Project'`; insert each: `INSERT INTO links (linkable_id, linkable_type, name, url, link_type_id, position) VALUES ($1, 'App\\Models\\Project', $2, $3, $4, $5)`.
- `syncAssets(userId: number, projectId: number, assets: ProjectAssetInput[], existingAssetUrls: string[], username: string)` — delete rows whose filename (full URL) not in existingAssetUrls, calling `deleteFile(bucket, objectKey)` per removed row (object key = filename minus `${minioPublicUrl}/${bucket}/` prefix); insert new rows: `INSERT INTO assets (assetable_id, assetable_type, display_name, filename, asset_type_id, size, mime_type, position) VALUES (...)`.
- `getProjectRow(projectId: number, userId: number)` — single project shaped like the `getProjectsBoardData` subquery (id, key, name, description, dates, is_public, hide_on_website, sorting_order, category name, status key, settings row, links array, assets array, technologies array) — reuse the same `jsonb_build_object` shape.

- [ ] **Step 1: Write failing tests for projects.ts**

`tests/unit/db/projects.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

const queryMock = vi.fn()
vi.mock('../../../server/db/db', () => ({ query: queryMock }))
vi.mock('../../../server/minio/client', () => ({
  deleteFile: vi.fn(),
  minioPublicUrl: 'http://minio:4810',
  minioBucket: 'projectsdashboard',
}))

import {
  getActiveStatuses,
  getAllProjects,
  createProject,
  updateProject,
  deleteProject,
  updateSortingOrders,
} from '../../../server/db/projects'

beforeEach(() => {
  queryMock.mockReset()
})

describe('getActiveStatuses', () => {
  it('returns active statuses', async () => {
    queryMock.mockResolvedValueOnce([{ id: 1, name: 'Planning', key: 'planning' }])
    const result = await getActiveStatuses()
    expect(result).toEqual([{ id: 1, name: 'Planning', key: 'planning' }])
    expect(queryMock).toHaveBeenCalledWith(expect.stringContaining('FROM status'), expect.any(Array))
  })
})

describe('getAllProjects', () => {
  it('returns projects WITHOUT visibility filter, ordered by sorting_order', async () => {
    queryMock.mockResolvedValueOnce([{ project: { id: 1, name: 'A', hide_on_website: true } }])
    await getAllProjects(7)
    const sql = queryMock.mock.calls[0][0]
    expect(sql).not.toMatch(/hide_on_website\s*=\s*FALSE/)
    expect(sql).not.toMatch(/is_public\s*=\s*TRUE/)
    expect(sql).toMatch(/ORDER BY pr\.sorting_order ASC/)
  })
})

describe('createProject', () => {
  it('creates project with category get-or-create, tags, links, assets, settings', async () => {
    // Queue must match createProject's call order exactly:
    // status → category → MAX(sorting_order) → project insert → settings → tags → links → assets → getProjectRow
    queryMock
      .mockResolvedValueOnce([{ id: 2 }]) // 1. status select
      .mockResolvedValueOnce([{ id: 3 }]) // 2. category get-or-create
      .mockResolvedValueOnce([{ n: 1 }]) // 3. MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99, key: 'x', name: 'X', hide_on_website: false }]) // 4. project insert
      .mockResolvedValueOnce([]) // 5. settings insert
      .mockResolvedValueOnce([]) // 6. tag delete
      .mockResolvedValueOnce([{ id: 21 }]) // 7. tag insert
      .mockResolvedValueOnce([]) // 8. taggables insert
      .mockResolvedValueOnce([]) // 9. technology delete
      .mockResolvedValueOnce([{ id: 22 }]) // 10. technology insert
      .mockResolvedValueOnce([]) // 11. taggables insert
      .mockResolvedValueOnce([]) // 12. links delete
      .mockResolvedValueOnce([{ id: 1 }]) // 13. link_type select (github)
      .mockResolvedValueOnce([]) // 14. link insert
      .mockResolvedValueOnce([]) // 15. assets current select (empty → no deletes)
      .mockResolvedValueOnce([{ project: { id: 99, name: 'X', technologies: ['vue'] } }]) // 16. getProjectRow

    const input = {
      userId: 7,
      name: 'My Project',
      description: 'desc',
      categoryName: 'Web',
      statusKey: 'planning',
      tags: ['api'],
      technologies: ['vue'],
      links: [{ title: 'Github', url: 'https://github.com/a/b' }],
      assets: [],
      settings: { showDescription: true, showCategory: true, showStatus: true, showDates: true, showTags: true, showTechnologies: true, showLinks: true, showAssets: true },
    }

    await createProject(input)
    const sqls = queryMock.mock.calls.map((c) => c[0])
    expect(sqls.some((s) => s.includes('INSERT INTO projects'))).toBe(true)
    expect(sqls.some((s) => s.includes('ON CONFLICT (key)'))).toBe(true)
    expect(sqls.some((s) => s.includes('INSERT INTO tags'))).toBe(true)
    expect(sqls.some((s) => s.includes('INSERT INTO project_settings'))).toBe(true)
  })

  it('throws when name or userId missing', async () => {
    await expect(createProject({ userId: 0, name: '', statusKey: 'x', tags: [], technologies: [], links: [], assets: [], settings: { showDescription: true, showCategory: true, showStatus: true, showDates: true, showTags: true, showTechnologies: true, showLinks: true, showAssets: true } })).rejects.toThrow('Project name and user ID are required')
  })
})

describe('updateSortingOrders', () => {
  it('updates sorting_order per project in given order for visible projects', async () => {
    queryMock.mockResolvedValueOnce([{ id: 5 }, { id: 6 }, { id: 8 }]) // ownership check
    queryMock.mockResolvedValue([]) // per-project UPDATEs
    await updateSortingOrders(7, [5, 6, 8])
    expect(queryMock.mock.calls.length).toBe(4) // 1 ownership check + 3 updates
    expect(queryMock.mock.calls[1][1]).toEqual([0, 5, 7])
    expect(queryMock.mock.calls[3][1]).toEqual([2, 8, 7])
  })

  it('rejects hidden projects in the list', async () => {
    queryMock.mockResolvedValue([]) // ownership check resolves [] → length mismatch
    await expect(updateSortingOrders(7, [5])).rejects.toThrow('Some projects are not valid for reordering')
  })
})

describe('deleteProject', () => {
  it('soft deletes', async () => {
    queryMock.mockResolvedValueOnce([{ id: 5 }])
    await deleteProject(5, 7)
    expect(queryMock.mock.calls[0][0]).toMatch(/UPDATE projects/)
    expect(queryMock.mock.calls[0][0]).toMatch(/deleted_at = NOW/)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- tests/unit/db/projects.test.ts`
Expected: FAIL — module not found / functions undefined.

- [ ] **Step 3: Implement server/db/projects.ts**

Append to existing file (keep `toggleHideOnWebsite` above unchanged):

```ts
import { query } from './db'
import { deleteFile, minioConfig } from '../minio/client'
import type { Project, ProjectInput, ProjectLinkInput, ProjectAssetInput, Status } from '../../app/types'

// ---------- helpers ----------

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function determineLinkType(title: string): string {
  const t = title.toLowerCase()
  if (t.includes('github')) return 'github'
  if (t.includes('linkedin')) return 'linkedin'
  if (t.includes('demo') || t.includes('live') || t.includes('project')) return 'liveurl'
  return 'portfolio'
}

function determineAssetType(filename: string, mimeType: string): string {
  const ext = (filename.split('.').pop() || '').toLowerCase()
  if (['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp'].includes(ext) || mimeType.startsWith('image/')) return 'images'
  if (['mp4', 'avi', 'mov'].includes(ext) || mimeType.startsWith('video/') || mimeType === 'video/quicktime') return 'videos'
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt'].includes(ext)) return 'documents'
  return 'others'
}

async function getOrCreateProjectCategory(userId: number, name: string): Promise<number> {
  const key = slugify(name)
  const result = await query<{ id: number }>(
    `INSERT INTO categories (name, key, user_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [name, key, userId]
  )
  return result[0].id
}

async function getOrCreateTypeId(table: 'link_types' | 'asset_types', key: string, name: string): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM ${table} WHERE key = $1`, [key])
  if (found.length > 0) return found[0].id
  const inserted = await query<{ id: number }>(`INSERT INTO ${table} (name, key) VALUES ($1, $2) RETURNING id`, [name, key])
  return inserted[0].id
}

async function syncTags(userId: number, projectId: number, type: 'tag' | 'technology', values: string[]) {
  await query(`DELETE FROM tags WHERE project_id = $1 AND user_id = $2 AND type = $3`, [projectId, userId, type])
  if (!values.length) return
  const json = JSON.stringify(values)
  const inserted = await query<{ id: number }>(
    `INSERT INTO tags (name, slug, type, order_column, user_id, project_id) VALUES ($1, $1, $2, 1, $3, $4) RETURNING id`,
    [json, type, userId, projectId]
  )
  await query(
    `INSERT INTO taggables (tag_id, taggable_id, taggable_type) VALUES ($1, $2, $3)`,
    [inserted[0].id, projectId, 'App\\Models\\Project']
  )
}

async function syncLinks(projectId: number, links: ProjectLinkInput[]) {
  await query(`DELETE FROM links WHERE linkable_id = $1 AND linkable_type = 'App\\Models\\Project'`, [projectId])
  for (let i = 0; i < links.length; i++) {
    const link = links[i]
    const typeKey = determineLinkType(link.title)
    const typeId = await getOrCreateTypeId('link_types', typeKey, typeKey)
    await query(
      `INSERT INTO links (linkable_id, linkable_type, name, url, link_type_id, position) VALUES ($1, 'App\\Models\\Project', $2, $3, $4, $5)`,
      [projectId, link.title, link.url, typeId, i]
    )
  }
}

function objectKeyFromUrl(url: string): string {
  const prefix = `${minioConfig.publicUrl}/${minioConfig.bucket}/`
  return url.startsWith(prefix) ? url.slice(prefix.length) : url
}

async function syncAssets(projectId: number, assets: ProjectAssetInput[], existingAssetUrls: string[]) {
  const current = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Project' AND deleted_at IS NULL`,
    [projectId]
  )
  for (const row of current) {
    if (!existingAssetUrls.includes(row.filename)) {
      await deleteFile(minioConfig.bucket, objectKeyFromUrl(row.filename)).catch((e) => console.error('MinIO delete failed', e))
      await query(`DELETE FROM assets WHERE id = $1`, [row.id])
    }
  }
  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i]
    const typeKey = asset.type || determineAssetType(asset.url.split('/').pop() || '', asset.mime_type)
    const typeId = await getOrCreateTypeId('asset_types', typeKey, typeKey)
    await query(
      `INSERT INTO assets (assetable_id, assetable_type, display_name, filename, asset_type_id, size, mime_type, position) VALUES ($1, 'App\\Models\\Project', $2, $3, $4, $5, $6, $7)`,
      [projectId, asset.display_name, asset.url, typeId, asset.size, asset.mime_type, i]
    )
  }
}

async function getProjectRow(projectId: number, userId: number): Promise<Project> {
  const rows = await query<{ project: Project }>(
    `SELECT jsonb_build_object(
        'id', pr.id, 'key', pr.key, 'name', pr.name, 'description', pr.description,
        'start_date', pr.start_date, 'end_date', pr.end_date,
        'is_public', pr.is_public, 'hide_on_website', pr.hide_on_website, 'sorting_order', pr.sorting_order,
        'created_at', pr.created_at, 'updated_at', pr.updated_at,
        'category', c.name, 'status', s.key,
        'settings', (SELECT row_to_json(ps) FROM project_settings ps WHERE ps.project_id = pr.id AND ps.user_id = $1),
        'links', (SELECT COALESCE(jsonb_agg(jsonb_build_object('title', l.name, 'url', l.url, 'type', lt.key)), '[]'::jsonb)
                  FROM links l JOIN link_types lt ON l.link_type_id = lt.id
                  WHERE l.linkable_id = pr.id AND l.linkable_type = 'App\\Models\\Project' AND l.deleted_at IS NULL),
        'assets', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'display_name', a.display_name, 'filename', a.filename, 'path', a.filename, 'url', a.filename, 'type', at.key, 'asset_type', jsonb_build_object('key', at.key, 'name', at.name))), '[]'::jsonb)
                   FROM assets a JOIN asset_types at ON a.asset_type_id = at.id
                   WHERE a.assetable_id = pr.id AND a.assetable_type = 'App\\Models\\Project' AND a.deleted_at IS NULL),
        'technologies', (SELECT COALESCE(to_jsonb(array_agg(DISTINCT value)), '[]'::jsonb)
                         FROM tags t, LATERAL jsonb_array_elements_text(t.name::jsonb) AS value
                         WHERE t.project_id = pr.id AND t.type = 'technology' AND t.user_id = $1)
    ) AS project
    FROM projects pr
    LEFT JOIN categories c ON pr.category_id = c.id
    LEFT JOIN status s ON pr.status_id = s.id
    WHERE pr.id = $2 AND pr.deleted_at IS NULL`,
    [userId, projectId]
  )
  return rows[0].project
}

// ---------- public functions ----------

export async function getActiveStatuses(): Promise<Status[]> {
  return query<Status>(`SELECT id, name, key FROM status WHERE is_active = true ORDER BY id`)
}

export async function getAllProjects(userId: number): Promise<Project[]> {
  // Same shape as getProjectsBoardData's project subquery, but NO visibility filters —
  // the management dashboard must see hidden projects.
  const rows = await query<{ project: Project }>(
    `SELECT jsonb_build_object(
        'id', pr.id, 'key', pr.key, 'name', pr.name, 'description', pr.description,
        'start_date', pr.start_date, 'end_date', pr.end_date,
        'is_public', pr.is_public, 'hide_on_website', pr.hide_on_website, 'sorting_order', pr.sorting_order,
        'created_at', pr.created_at, 'updated_at', pr.updated_at,
        'category', c.name, 'status', s.key,
        'settings', (SELECT row_to_json(ps) FROM project_settings ps WHERE ps.project_id = pr.id AND ps.user_id = $1),
        'links', (SELECT COALESCE(jsonb_agg(jsonb_build_object('title', l.name, 'url', l.url, 'type', lt.key)), '[]'::jsonb)
                  FROM links l JOIN link_types lt ON l.link_type_id = lt.id
                  WHERE l.linkable_id = pr.id AND l.linkable_type = 'App\\Models\\Project' AND l.deleted_at IS NULL),
        'assets', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'display_name', a.display_name, 'filename', a.filename, 'path', a.filename, 'url', a.filename, 'type', at.key, 'asset_type', jsonb_build_object('key', at.key, 'name', at.name))), '[]'::jsonb)
                   FROM assets a JOIN asset_types at ON a.asset_type_id = at.id
                   WHERE a.assetable_id = pr.id AND a.assetable_type = 'App\\Models\\Project' AND a.deleted_at IS NULL),
        'technologies', (SELECT COALESCE(to_jsonb(array_agg(DISTINCT value)), '[]'::jsonb)
                         FROM tags t, LATERAL jsonb_array_elements_text(t.name::jsonb) AS value
                         WHERE t.project_id = pr.id AND t.type = 'technology' AND t.user_id = $1)
    ) AS project
    FROM projects pr
    LEFT JOIN categories c ON pr.category_id = c.id
    LEFT JOIN status s ON pr.status_id = s.id
    WHERE pr.user_id = $1 AND pr.deleted_at IS NULL
    ORDER BY pr.sorting_order ASC, pr.created_at DESC`,
    [userId]
  )
  return rows.map((r) => r.project)
}

export async function createProject(input: ProjectInput): Promise<Project> {
  if (!input.userId || !input.name) throw new Error('Project name and user ID are required')

  const statusResult = await query<{ id: number }>(`SELECT id FROM status WHERE key = $1 AND is_active = true`, [input.statusKey])
  if (statusResult.length === 0) throw new Error('Invalid status')
  const statusId = statusResult[0].id

  const categoryId = input.categoryName ? await getOrCreateProjectCategory(input.userId, input.categoryName) : null
  const key = `${slugify(input.name)}-${Date.now()}`

  const nextOrder = await query<{ n: number }>(
    `SELECT COALESCE(MAX(sorting_order), 0) + 1 AS n FROM projects WHERE user_id = $1 AND deleted_at IS NULL`,
    [input.userId]
  )

  const inserted = await query<Project>(
    `INSERT INTO projects (key, name, description, start_date, end_date, status_id, category_id, user_id, is_public, sorting_order, hide_on_website)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9, false)
     RETURNING id, key, name, description, start_date, end_date, is_public, hide_on_website, sorting_order, created_at, updated_at`,
    [key, input.name, input.description || null, input.startDate || null, input.endDate || null, statusId, categoryId, input.userId, nextOrder[0].n]
  )
  const projectId = inserted[0].id

  const s = input.settings
  await query(
    `INSERT INTO project_settings (project_id, user_id, show_description, show_category, show_status, show_dates, show_tags, show_technologies, show_links, show_assets)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [projectId, input.userId, s.showDescription, s.showCategory, s.showStatus, s.showDates, s.showTags, s.showTechnologies, s.showLinks, s.showAssets]
  )

  await syncTags(input.userId, projectId, 'tag', input.tags)
  await syncTags(input.userId, projectId, 'technology', input.technologies)
  await syncLinks(projectId, input.links)
  await syncAssets(projectId, input.assets, [])

  return getProjectRow(projectId, input.userId)
}

export async function updateProject(projectId: number, input: ProjectInput): Promise<Project> {
  const owned = await query(`SELECT id FROM projects WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, [projectId, input.userId])
  if (owned.length === 0) throw new Error('Project not found')

  const statusResult = await query<{ id: number }>(`SELECT id FROM status WHERE key = $1 AND is_active = true`, [input.statusKey])
  if (statusResult.length === 0) throw new Error('Invalid status')

  const categoryId = input.categoryName ? await getOrCreateProjectCategory(input.userId, input.categoryName) : null

  await query(
    `UPDATE projects SET name = $1, description = $2, start_date = $3, end_date = $4, status_id = $5, category_id = $6, updated_at = NOW()
     WHERE id = $7 AND user_id = $8`,
    [input.name, input.description || null, input.startDate || null, input.endDate || null, statusResult[0].id, categoryId, projectId, input.userId]
  )

  const s = input.settings
  await query(
    `UPDATE project_settings SET show_description = $1, show_category = $2, show_status = $3, show_dates = $4, show_tags = $5, show_technologies = $6, show_links = $7, show_assets = $8, updated_at = NOW()
     WHERE project_id = $9 AND user_id = $10`,
    [s.showDescription, s.showCategory, s.showStatus, s.showDates, s.showTags, s.showTechnologies, s.showLinks, s.showAssets, projectId, input.userId]
  )

  await syncTags(input.userId, projectId, 'tag', input.tags)
  await syncTags(input.userId, projectId, 'technology', input.technologies)
  await syncLinks(projectId, input.links)
  const existingUrls = input.assets.map((a) => a.url)
  await syncAssets(projectId, input.assets, existingUrls)

  return getProjectRow(projectId, input.userId)
}

export async function deleteProject(projectId: number, userId: number): Promise<void> {
  const result = await query(
    `UPDATE projects SET deleted_at = NOW() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL RETURNING id`,
    [projectId, userId]
  )
  if (result.length === 0) throw new Error('Project not found')
}

export async function updateSortingOrders(userId: number, projectIds: number[]): Promise<void> {
  const owned = await query<{ id: number }>(
    `SELECT id FROM projects WHERE user_id = $1 AND deleted_at IS NULL AND hide_on_website = FALSE AND id = ANY($2)`,
    [userId, projectIds]
  )
  if (owned.length !== projectIds.length) throw new Error('Some projects are not valid for reordering')

  for (let i = 0; i < projectIds.length; i++) {
    await query(`UPDATE projects SET sorting_order = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3`, [i, projectIds[i], userId])
  }
}
```

Note: `minioPublicUrl`/`minioBucket` used in test mock — real code uses `minioConfig.publicUrl`/`minioConfig.bucket` (exported from client.ts).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/unit/db/projects.test.ts`
Expected: all pass. Adjust mocks if call-order differs — the assertions on SQL substrings are order-insensitive; only `updateSortingOrders` asserts call args exactly.

- [ ] **Step 5: Commit**

```bash
git add server/db/projects.ts tests/unit/db/projects.test.ts
git commit -m "feat(projects): add project CRUD, sorting and status db layer"
```

---

### Task 4: server/db/profile.ts — profile update + link/asset/photo removal

**Files:**
- Create: `server/db/profile.ts`
- Create: `tests/unit/db/profile.test.ts`

**Interfaces:**
- Consumes: `query` from `./db`; `deleteFile` + `minioConfig` from `../minio/client` (Task 5); `ProfileUpdateInput` (Task 2).
- Produces: `updateProfile(input: ProfileUpdateInput): Promise<void>`, `syncProfileLinks(profileId: number, links: ProjectLinkInput[]): Promise<void>`, `removeProfilePhoto(profileId: number): Promise<void>`, `removeProfileAsset(assetId: number): Promise<void>`, `removeProfileLink(linkId: number): Promise<void>`, `getProfileRow(profileId: number): Promise<UserProfile>` (same shape as user_profile CTE in getProjectsBoardData for refresh).

- [ ] **Step 1: Write failing tests**

`tests/unit/db/profile.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

const queryMock = vi.fn()
vi.mock('../../../server/db/db', () => ({ query: queryMock }))
vi.mock('../../../server/minio/client', () => ({
  deleteFile: vi.fn(),
  minioConfig: { publicUrl: 'http://minio:4810', bucket: 'projectsdashboard' },
}))

import { updateProfile, syncProfileLinks, removeProfilePhoto, removeProfileAsset, removeProfileLink } from '../../../server/db/profile'

beforeEach(() => queryMock.mockReset())

describe('updateProfile', () => {
  it('updates editable fields and nulls missing ones', async () => {
    queryMock.mockResolvedValueOnce([{ id: 1 }]) // UPDATE profiles
    queryMock.mockResolvedValue([]) // links delete + documents current select
    await updateProfile({
      profileId: 1,
      name: 'Jane',
      designation: 'Dev',
      links: [],
      documents: [],
    })
    const sql = queryMock.mock.calls[0][0]
    expect(sql).toMatch(/UPDATE profiles/)
    expect(sql).toMatch(/designation/)
    expect(queryMock.mock.calls[0][1]).toContain('Jane')
  })
})

describe('syncProfileLinks', () => {
  it('deletes all then inserts with heuristics', async () => {
    queryMock
      .mockResolvedValueOnce([]) // delete
      .mockResolvedValueOnce([{ id: 1 }]) // link type github
      .mockResolvedValueOnce([]) // insert
      .mockResolvedValueOnce([{ id: 2 }]) // link type portfolio
      .mockResolvedValueOnce([]) // insert
    await syncProfileLinks(5, [
      { title: 'Github', url: 'https://github.com/x' },
      { title: 'Website', url: 'https://x.dev' },
    ])
    const typeQueries = queryMock.mock.calls.filter((c) => String(c[0]).includes('FROM link_types'))
    expect(typeQueries.map((c) => c[1])).toEqual([['github'], ['portfolio']])
  })
})

describe('removeProfilePhoto', () => {
  it('deletes Profile Photo asset and MinIO object', async () => {
    queryMock
      .mockResolvedValueOnce([{ filename: 'http://minio:4810/projectsdashboard/u/profile/1_p.png' }])
      .mockResolvedValueOnce([])
    await removeProfilePhoto(5)
    expect(queryMock.mock.calls[1][0]).toMatch(/DELETE FROM assets/)
  })
})

describe('removeProfileAsset', () => {
  it('deletes asset by id and its MinIO object', async () => {
    queryMock.mockResolvedValueOnce([{ filename: 'http://minio:4810/projectsdashboard/u/documents/1_cv.pdf' }])
    await removeProfileAsset(9)
    expect(queryMock.mock.calls[0][0]).toMatch(/SELECT .* FROM assets/)
  })
})

describe('removeProfileLink', () => {
  it('deletes link by id', async () => {
    queryMock.mockResolvedValueOnce([{ id: 9 }])
    await removeProfileLink(9)
    expect(queryMock.mock.calls[0][0]).toMatch(/DELETE FROM links/)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- tests/unit/db/profile.test.ts`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement server/db/profile.ts**

```ts
import { query } from './db'
import { deleteFile, minioConfig } from '../minio/client'
import type { ProfileUpdateInput, ProjectLinkInput, UserProfile } from '../../app/types'

function determineLinkType(title: string): string {
  const t = title.toLowerCase()
  if (t.includes('github')) return 'github'
  if (t.includes('linkedin')) return 'linkedin'
  if (t.includes('demo') || t.includes('live') || t.includes('project')) return 'liveurl'
  return 'portfolio'
}

function objectKeyFromUrl(url: string): string {
  const prefix = `${minioConfig.publicUrl}/${minioConfig.bucket}/`
  return url.startsWith(prefix) ? url.slice(prefix.length) : url
}

async function getOrCreateLinkTypeId(key: string): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM link_types WHERE key = $1`, [key])
  if (found.length > 0) return found[0].id
  const inserted = await query<{ id: number }>(`INSERT INTO link_types (name, key) VALUES ($1, $1) RETURNING id`, [key])
  return inserted[0].id
}

async function getAssetTypeId(key: string): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM asset_types WHERE key = $1`, [key])
  if (found.length > 0) return found[0].id
  const inserted = await query<{ id: number }>(`INSERT INTO asset_types (name, key) VALUES ($1, $1) RETURNING id`, [key])
  return inserted[0].id
}

export async function updateProfile(input: ProfileUpdateInput): Promise<void> {
  await query(
    `UPDATE profiles
     SET name = $1, designation = $2, bio = $3, street = $4, city = $5, province = $6, country = $7, updated_at = NOW()
     WHERE id = $8`,
    [
      input.name ?? null,
      input.designation ?? null,
      input.bio ?? null,
      input.street ?? null,
      input.city ?? null,
      input.province ?? null,
      input.country ?? null,
      input.profileId,
    ]
  )

  // Profile photo: replace previous 'Profile Photo' asset when new photo provided
  if (input.photoUrl) {
    const previous = await query<{ id: number; filename: string }>(
      `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Profile' AND display_name = 'Profile Photo' AND deleted_at IS NULL`,
      [input.profileId]
    )
    for (const row of previous) {
      await deleteFile(minioConfig.bucket, objectKeyFromUrl(row.filename)).catch((e) => console.error('MinIO delete failed', e))
      await query(`DELETE FROM assets WHERE id = $1`, [row.id])
    }
    const imageTypeId = await getAssetTypeId('images')
    await query(
      `INSERT INTO assets (assetable_id, assetable_type, display_name, filename, asset_type_id, size, mime_type, position)
       VALUES ($1, 'App\\Models\\Profile', 'Profile Photo', $2, $3, $4, $5, 0)`,
      [input.profileId, input.photoUrl, imageTypeId, 0, 'image/jpeg']
    )
  }

  await syncProfileLinks(input.profileId, input.links)

  // Documents: keep existing 'Profile Photo' asset; delete document assets not in submitted list, insert new ones
  const current = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Profile' AND display_name <> 'Profile Photo' AND deleted_at IS NULL`,
    [input.profileId]
  )
  const submittedUrls = new Set(input.documents.map((d) => d.url))
  for (const row of current) {
    if (!submittedUrls.has(row.filename)) {
      await deleteFile(minioConfig.bucket, objectKeyFromUrl(row.filename)).catch((e) => console.error('MinIO delete failed', e))
      await query(`DELETE FROM assets WHERE id = $1`, [row.id])
    }
  }
  for (let i = 0; i < input.documents.length; i++) {
    const doc = input.documents[i]
    const typeId = await getAssetTypeId(doc.type || 'documents')
    await query(
      `INSERT INTO assets (assetable_id, assetable_type, display_name, filename, asset_type_id, size, mime_type, position)
       VALUES ($1, 'App\\Models\\Profile', $2, $3, $4, $5, $6, $7)`,
      [input.profileId, doc.display_name, doc.url, typeId, doc.size, doc.mime_type, i]
    )
  }
}

export async function syncProfileLinks(profileId: number, links: ProjectLinkInput[]): Promise<void> {
  await query(`DELETE FROM links WHERE linkable_id = $1 AND linkable_type = 'App\\Models\\Profile'`, [profileId])
  for (let i = 0; i < links.length; i++) {
    const typeKey = determineLinkType(links[i].title)
    const typeId = await getOrCreateLinkTypeId(typeKey)
    await query(
      `INSERT INTO links (linkable_id, linkable_type, name, url, link_type_id, position) VALUES ($1, 'App\\Models\\Profile', $2, $3, $4, $5)`,
      [profileId, links[i].title, links[i].url, typeId, i]
    )
  }
}

export async function removeProfilePhoto(profileId: number): Promise<void> {
  const rows = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Profile' AND display_name = 'Profile Photo' AND deleted_at IS NULL`,
    [profileId]
  )
  for (const row of rows) {
    await deleteFile(minioConfig.bucket, objectKeyFromUrl(row.filename)).catch((e) => console.error('MinIO delete failed', e))
    await query(`DELETE FROM assets WHERE id = $1`, [row.id])
  }
}

export async function removeProfileAsset(assetId: number): Promise<void> {
  const rows = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE id = $1 AND assetable_type = 'App\\Models\\Profile' AND deleted_at IS NULL`,
    [assetId]
  )
  for (const row of rows) {
    await deleteFile(minioConfig.bucket, objectKeyFromUrl(row.filename)).catch((e) => console.error('MinIO delete failed', e))
    await query(`DELETE FROM assets WHERE id = $1`, [row.id])
  }
}

export async function removeProfileLink(linkId: number): Promise<void> {
  await query(`DELETE FROM links WHERE id = $1 AND linkable_type = 'App\\Models\\Profile'`, [linkId])
}

export async function getProfileRow(profileId: number): Promise<UserProfile> {
  const rows = await query<UserProfile>(
    `SELECT u.id AS user_id, u.username, u.email, p.* ,
        (SELECT a.filename FROM assets a JOIN asset_types at ON a.asset_type_id = at.id
         WHERE a.assetable_id = p.id AND a.assetable_type = 'App\\Models\\Profile' AND a.display_name = 'Profile Photo' AND at.key = 'images' AND a.deleted_at IS NULL LIMIT 1) AS profile_photo_url,
        (SELECT COALESCE(jsonb_agg(jsonb_build_object('title', l.name, 'url', l.url, 'type', lt.key)), '[]'::jsonb)
         FROM links l JOIN link_types lt ON l.link_type_id = lt.id
         WHERE l.linkable_id = p.id AND l.linkable_type = 'App\\Models\\Profile' AND l.deleted_at IS NULL) AS links,
        (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'display_name', a.display_name, 'filename', a.filename, 'path', a.filename, 'url', a.filename, 'type', at.key, 'asset_type', jsonb_build_object('key', at.key, 'name', at.name))), '[]'::jsonb)
         FROM assets a JOIN asset_types at ON a.asset_type_id = at.id
         WHERE a.assetable_id = p.id AND a.assetable_type = 'App\\Models\\Profile' AND a.display_name <> 'Profile Photo' AND at.key = 'documents' AND a.deleted_at IS NULL) AS documents
     FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE p.id = $1`,
    [profileId]
  )
  return rows[0]
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- tests/unit/db/profile.test.ts`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add server/db/profile.ts tests/unit/db/profile.test.ts
git commit -m "feat(profile): add profile update and asset/link removal db layer"
```

---

### Task 5: MinIO delete + upload rules + upload endpoint extension

**Files:**
- Modify: `server/minio/client.ts` (append `deleteFile`)
- Create: `server/utils/uploadRules.ts`
- Modify: `server/api/upload.post.ts`
- Create: `tests/unit/utils/uploadRules.test.ts`

**Interfaces:**
- Consumes: `minioClient` from client.ts.
- Produces: `deleteFile(bucketName: string, objectName: string): Promise<void>` (used by Tasks 3, 4); `uploadRules(fileType: string)` → `{ allowedTypes: string[]; maxSize: number; folder: string }` (folder resolved per file type/mime by `resolveFolder(fileType, fileTypeMime, filename)`).

- [ ] **Step 1: Write failing test for uploadRules**

`tests/unit/utils/uploadRules.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { resolveFolder, getLimits } from '../../../server/utils/uploadRules'

describe('resolveFolder', () => {
  it('routes project image/video/doc/other to their folders', () => {
    expect(resolveFolder('project-asset', 'image/png', 'x.png')).toBe('images')
    expect(resolveFolder('project-asset', 'video/mp4', 'x.mp4')).toBe('videos')
    expect(resolveFolder('project-asset', 'application/pdf', 'x.pdf')).toBe('documents')
    expect(resolveFolder('project-asset', 'application/zip', 'x.zip')).toBe('others')
    expect(resolveFolder('project-asset', 'video/quicktime', 'x.mov')).toBe('videos')
  })
  it('routes profile photo and documents', () => {
    expect(resolveFolder('profile-photo', 'image/png', 'x.png')).toBe('profile')
    expect(resolveFolder('profile-document', 'application/pdf', 'x.pdf')).toBe('documents')
    expect(resolveFolder('certificate', 'application/pdf', 'x.pdf')).toBe('documents')
  })
})

describe('getLimits', () => {
  it('gives per-context allowed types and sizes', () => {
    const project = getLimits('project-asset')
    expect(project.maxSize).toBe(100 * 1024 * 1024)
    expect(project.allowedTypes).toContain('application/pdf')
    expect(project.allowedTypes).toContain('video/mp4')
    const photo = getLimits('profile-photo')
    expect(photo.maxSize).toBe(5 * 1024 * 1024)
    const doc = getLimits('profile-document')
    expect(doc.maxSize).toBe(10 * 1024 * 1024)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- tests/unit/utils/uploadRules.test.ts`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement server/utils/uploadRules.ts**

```ts
const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
const VIDEO_TYPES = ['video/mp4', 'video/avi', 'video/mov', 'video/quicktime']
const DOC_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
const PROJECT_EXTRA_TYPES = [
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'application/x-rar-compressed',
  'application/vnd.rar',
]

export interface UploadContext {
  allowedTypes: string[]
  maxSize: number
}

export function getLimits(fileType: string): UploadContext {
  switch (fileType) {
    case 'project-asset':
      return { allowedTypes: [...IMAGE_TYPES, ...VIDEO_TYPES, ...DOC_TYPES, ...PROJECT_EXTRA_TYPES], maxSize: 100 * 1024 * 1024 }
    case 'profile-document':
      return { allowedTypes: [...IMAGE_TYPES, ['image/svg+xml'], ...VIDEO_TYPES, ...DOC_TYPES], maxSize: 10 * 1024 * 1024 }
    case 'profile-photo':
      return { allowedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'], maxSize: 5 * 1024 * 1024 }
    default:
      // certificate | publication | image — existing behavior
      return { allowedTypes: [...IMAGE_TYPES, 'application/pdf'], maxSize: 10 * 1024 * 1024 }
  }
}

const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp']
const VIDEO_EXTS = ['mp4', 'avi', 'mov']
const DOC_EXTS = ['pdf', 'doc', 'docx', 'txt']

export function resolveFolder(fileType: string, mimeType: string, filename: string): string {
  if (fileType === 'profile-photo') return 'profile'
  if (fileType === 'certificate' || fileType === 'publication' || fileType === 'profile-document') return 'documents'
  if (fileType !== 'project-asset') return 'images'

  const ext = (filename.split('.').pop() || '').toLowerCase()
  if (IMAGE_EXTS.includes(ext) || mimeType.startsWith('image/')) return 'images'
  if (VIDEO_EXTS.includes(ext) || mimeType.startsWith('video/')) return 'videos'
  if (DOC_EXTS.includes(ext) || mimeType === 'application/pdf' || mimeType.includes('document')) return 'documents'
  return 'others'
}
```

Note: flattening bug in `profile-document` allowedTypes above (nested array) — write it correctly:

```ts
case 'profile-document':
  return { allowedTypes: [...IMAGE_TYPES, 'image/svg+xml', ...VIDEO_TYPES, ...DOC_TYPES], maxSize: 10 * 1024 * 1024 }
```

- [ ] **Step 4: Add deleteFile to server/minio/client.ts**

Append:

```ts
// Delete file from MinIO
export const deleteFile = async (bucketName: string, objectName: string) => {
  try {
    await minioClient.removeObject(bucketName, objectName)
  } catch (error) {
    console.error('Error deleting file from MinIO:', error)
    throw error
  }
}
```

- [ ] **Step 5: Rewrite server/api/upload.post.ts validation + folder logic**

Replace lines 32-56 (the allowedTypes/size/folder block) with:

```ts
import { getLimits, resolveFolder } from '../utils/uploadRules'

// ...inside handler, after filename check:
    const limits = getLimits(fileType)

    if (!limits.allowedTypes.includes(file.type || '')) {
      throw createError({
        statusCode: 400,
        statusMessage: 'File type not allowed for this upload context'
      })
    }

    if (file.data.length > limits.maxSize) {
      throw createError({
        statusCode: 400,
        statusMessage: `File size must be less than ${Math.round(limits.maxSize / 1024 / 1024)}MB`
      })
    }

    // Generate unique filename
    const timestamp = Date.now()
    const folder = resolveFolder(fileType, file.type || '', file.filename)
    const objectName = `${username}/${folder}/${timestamp}_${file.filename}`
```

- [ ] **Step 6: Run all tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add server/minio/client.ts server/utils/uploadRules.ts server/api/upload.post.ts tests/unit/utils/uploadRules.test.ts
git commit -m "feat(upload): extend upload contexts and add MinIO delete"
```

---

### Task 6: Project API handlers

**Files:**
- Create: `server/api/statuses.get.ts`
- Create: `server/api/projects.get.ts`
- Create: `server/api/projects.post.ts`
- Create: `server/api/projects.put.ts`
- Create: `server/api/projects.delete.ts`
- Create: `server/api/projects/update-sorting-orders.post.ts`
- Create: `tests/unit/api/projects-api.test.ts`

**Interfaces:**
- Consumes: db functions from Task 3. Note: there is an existing `projects.toggle.ts` (hide_on_website) — DO NOT touch it.
- Produces: REST surface for Task 9 page and Task 10 forms.

Handler shape follows `skills.post.ts` convention: try/catch, `if (error.statusCode) throw error` then 500.

- [ ] **Step 1: Write failing handler tests**

`tests/unit/api/projects-api.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('h3', async (importOriginal) => {
  const actual = await importOriginal<typeof import('h3')>()
  return { ...actual, readBody: vi.fn(), getQuery: vi.fn() }
})
vi.mock('../../../server/db/projects', () => ({
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
  updateSortingOrders: vi.fn(),
  getActiveStatuses: vi.fn(),
  getAllProjects: vi.fn(),
}))
vi.mock('../../../server/db/models', () => ({
  UserModel: { firstOrCreate: vi.fn().mockResolvedValue({ id: 7 }) },
}))

import { readBody, getQuery } from 'h3'
import createHandler from '../../../server/api/projects.post'
import statusesHandler from '../../../server/api/statuses.get'
import { createProject, getActiveStatuses } from '../../../server/db/projects'

beforeEach(() => vi.clearAllMocks())

describe('POST /api/projects', () => {
  it('returns 400 when name missing', async () => {
    vi.mocked(readBody).mockResolvedValue({ userId: 7, name: '', statusKey: 'planning', tags: [], technologies: [], links: [], assets: [], settings: {} })
    await expect(createHandler({} as any)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('creates and returns project', async () => {
    vi.mocked(readBody).mockResolvedValue({
      userId: 7, name: 'X', statusKey: 'planning', tags: [], technologies: [], links: [], assets: [],
      settings: { showDescription: true, showCategory: true, showStatus: true, showDates: true, showTags: true, showTechnologies: true, showLinks: true, showAssets: true },
    })
    vi.mocked(createProject).mockResolvedValue({ id: 1, name: 'X' } as any)
    const res = await createHandler({} as any)
    expect(res).toEqual({ success: true, data: { id: 1, name: 'X' } })
  })
})

describe('GET /api/statuses', () => {
  it('returns statuses', async () => {
    vi.mocked(getActiveStatuses).mockResolvedValue([{ id: 1, name: 'Planning', key: 'planning' }])
    const res = await statusesHandler({} as any)
    expect(res).toEqual({ success: true, data: [{ id: 1, name: 'Planning', key: 'planning' }] })
  })
})
```

Note: `createError` from h3 is real; handler must throw `createError` — asserting via `rejects.toMatchObject({ statusCode: 400 })` works because h3 createError returns an Error with `statusCode`.

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- tests/unit/api/projects-api.test.ts`
Expected: FAIL — handlers missing.

- [ ] **Step 3: Implement handlers**

`server/api/statuses.get.ts`:

```ts
import { getActiveStatuses } from '../db/projects'

export default defineEventHandler(async () => {
  try {
    const statuses = await getActiveStatuses()
    return { success: true, data: statuses }
  } catch (error: any) {
    console.error('Error fetching statuses:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to fetch statuses' })
  }
})
```

`server/api/projects.get.ts`:

```ts
import { getAllProjects } from '../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const userId = Number(getQuery(event).userId)
    if (!userId) {
      throw createError({ statusCode: 401, statusMessage: 'User not authenticated' })
    }
    const projects = await getAllProjects(userId)
    return { success: true, data: projects }
  } catch (error: any) {
    console.error('Error fetching projects:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to fetch projects' })
  }
})
```

`server/api/projects.post.ts`:

```ts
import { createProject } from '../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { userId, name, description, categoryName, startDate, endDate, statusKey, tags = [], technologies = [], links = [], assets = [], settings } = body

    if (!userId || !name) {
      throw createError({ statusCode: 400, statusMessage: 'Project name is required' })
    }
    if (!statusKey) {
      throw createError({ statusCode: 400, statusMessage: 'Status is required' })
    }
    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      throw createError({ statusCode: 400, statusMessage: 'End date must be after start date' })
    }
    const allSettings = {
      showDescription: settings?.showDescription ?? true,
      showCategory: settings?.showCategory ?? true,
      showStatus: settings?.showStatus ?? true,
      showDates: settings?.showDates ?? true,
      showTags: settings?.showTags ?? true,
      showTechnologies: settings?.showTechnologies ?? true,
      showLinks: settings?.showLinks ?? true,
      showAssets: settings?.showAssets ?? true,
    }

    const project = await createProject({ userId, name, description, categoryName, startDate, endDate, statusKey, tags, technologies, links, assets, settings: allSettings })
    return { success: true, data: project }
  } catch (error: any) {
    console.error('Error creating project:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to create project' })
  }
})
```

`server/api/projects.put.ts` — same body handling, calls `updateProject(Number(getQuery(event).id), input)`; 400 when `!id`:

```ts
import { updateProject } from '../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const projectId = Number(getQuery(event).id)
    if (!projectId) {
      throw createError({ statusCode: 400, statusMessage: 'Project ID is required' })
    }
    const { userId, name, description, categoryName, startDate, endDate, statusKey, tags = [], technologies = [], links = [], assets = [], settings } = body
    if (!userId || !name) {
      throw createError({ statusCode: 400, statusMessage: 'Project name is required' })
    }
    if (!statusKey) {
      throw createError({ statusCode: 400, statusMessage: 'Status is required' })
    }
    const allSettings = {
      showDescription: settings?.showDescription ?? true,
      showCategory: settings?.showCategory ?? true,
      showStatus: settings?.showStatus ?? true,
      showDates: settings?.showDates ?? true,
      showTags: settings?.showTags ?? true,
      showTechnologies: settings?.showTechnologies ?? true,
      showLinks: settings?.showLinks ?? true,
      showAssets: settings?.showAssets ?? true,
    }
    const project = await updateProject(projectId, { userId, name, description, categoryName, startDate, endDate, statusKey, tags, technologies, links, assets, settings: allSettings })
    return { success: true, data: project }
  } catch (error: any) {
    console.error('Error updating project:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to update project' })
  }
})
```

`server/api/projects.delete.ts`:

```ts
import { deleteProject } from '../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const projectId = Number(getQuery(event).id)
    const userId = Number(getQuery(event).userId)
    if (!projectId || !userId) {
      throw createError({ statusCode: 400, statusMessage: 'Project ID and user ID are required' })
    }
    await deleteProject(projectId, userId)
    return { success: true }
  } catch (error: any) {
    console.error('Error deleting project:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to delete project' })
  }
})
```

`server/api/projects/update-sorting-orders.post.ts`:

```ts
import { updateSortingOrders } from '../../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { userId, projectIds } = body
    if (!userId || !Array.isArray(projectIds)) {
      throw createError({ statusCode: 400, statusMessage: 'User ID and project IDs are required' })
    }
    await updateSortingOrders(userId, projectIds)
    return { success: true }
  } catch (error: any) {
    console.error('Error updating sorting orders:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to update sorting order' })
  }
})
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: all pass. (If `rejects.toMatchObject` fails because h3 createError returns plain object not Error, change assertion to `rejects.toEqual(expect.objectContaining({ statusCode: 400 }))`.)

- [ ] **Step 5: Commit**

```bash
git add server/api/statuses.get.ts server/api/projects.get.ts server/api/projects.post.ts server/api/projects.put.ts server/api/projects.delete.ts server/api/projects/update-sorting-orders.post.ts tests/unit/api/projects-api.test.ts
git commit -m "feat(projects): add project and status API endpoints"
```

---

### Task 7: Profile API handlers

**Files:**
- Create: `server/api/profile.post.ts`
- Create: `server/api/profile/photo.delete.ts`
- Create: `server/api/profile/assets.delete.ts`
- Create: `server/api/profile/links.delete.ts`
- Create: `tests/unit/api/profile-api.test.ts`

**Interfaces:**
- Consumes: db functions from Task 4, `UserModel` from `server/db/models` (for userId → profileId resolution).
- Produces: REST surface for Task 11 ProfileForm + UserInfo.

Profile resolution helper inside `profile.post.ts`: `ProfileModel.findByUserId(userId)` (exists in models.ts). 404 when profile missing.

- [ ] **Step 1: Write failing tests**

`tests/unit/api/profile-api.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('h3', async (importOriginal) => {
  const actual = await importOriginal<typeof import('h3')>()
  return { ...actual, readBody: vi.fn(), getQuery: vi.fn() }
})
vi.mock('../../../server/db/profile', () => ({
  updateProfile: vi.fn(),
  removeProfilePhoto: vi.fn(),
  removeProfileAsset: vi.fn(),
  removeProfileLink: vi.fn(),
}))
vi.mock('../../../server/db/models', () => ({
  ProfileModel: { findByUserId: vi.fn().mockResolvedValue({ id: 5 }) },
}))

import { readBody, getQuery } from 'h3'
import profilePostHandler from '../../../server/api/profile.post'
import photoDeleteHandler from '../../../server/api/profile/photo.delete'
import assetDeleteHandler from '../../../server/api/profile/assets.delete'
import linkDeleteHandler from '../../../server/api/profile/links.delete'
import { updateProfile, removeProfileAsset } from '../../../server/db/profile'

beforeEach(() => vi.clearAllMocks())

describe('POST /api/profile', () => {
  it('returns 404 when profile missing', async () => {
    const { ProfileModel } = await import('../../../server/db/models')
    vi.mocked(ProfileModel.findByUserId).mockResolvedValueOnce(null)
    vi.mocked(readBody).mockResolvedValue({ userId: 7 })
    await expect(profilePostHandler({} as any)).rejects.toEqual(expect.objectContaining({ statusCode: 404 }))
  })

  it('updates profile', async () => {
    vi.mocked(readBody).mockResolvedValue({ userId: 7, name: 'Jane', links: [], documents: [] })
    const res = await profilePostHandler({} as any)
    expect(updateProfile).toHaveBeenCalled()
    expect(res).toEqual({ success: true })
  })
})

describe('DELETE /api/profile/assets', () => {
  it('requires id', async () => {
    vi.mocked(getQuery).mockReturnValue({})
    await expect(assetDeleteHandler({} as any)).rejects.toEqual(expect.objectContaining({ statusCode: 400 }))
  })
  it('deletes asset', async () => {
    vi.mocked(getQuery).mockReturnValue({ id: '9' })
    await assetDeleteHandler({} as any)
    expect(removeProfileAsset).toHaveBeenCalledWith(9)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- tests/unit/api/profile-api.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement handlers**

`server/api/profile.post.ts`:

```ts
import { updateProfile } from '../db/profile'
import { ProfileModel } from '../db/models'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { userId, name, designation, bio, street, city, province, country, photoUrl, links = [], documents = [] } = body

    if (!userId) {
      throw createError({ statusCode: 401, statusMessage: 'User not authenticated' })
    }

    const profile = await ProfileModel.findByUserId(userId)
    if (!profile) {
      throw createError({ statusCode: 404, statusMessage: 'Profile not found' })
    }

    await updateProfile({
      profileId: profile.id,
      name,
      designation,
      bio,
      street,
      city,
      province,
      country,
      photoUrl,
      links,
      documents,
    })

    return { success: true }
  } catch (error: any) {
    console.error('Error updating profile:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to update profile' })
  }
})
```

`server/api/profile/photo.delete.ts`:

```ts
import { removeProfilePhoto } from '../../db/profile'
import { ProfileModel } from '../../db/models'

export default defineEventHandler(async (event) => {
  try {
    const userId = Number(getQuery(event).userId)
    if (!userId) {
      throw createError({ statusCode: 400, statusMessage: 'User ID is required' })
    }
    const profile = await ProfileModel.findByUserId(userId)
    if (!profile) {
      throw createError({ statusCode: 404, statusMessage: 'Profile not found' })
    }
    await removeProfilePhoto(profile.id)
    return { success: true }
  } catch (error: any) {
    console.error('Error removing profile photo:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to remove profile photo' })
  }
})
```

`server/api/profile/assets.delete.ts`:

```ts
import { removeProfileAsset } from '../../db/profile'

export default defineEventHandler(async (event) => {
  try {
    const assetId = Number(getQuery(event).id)
    if (!assetId) {
      throw createError({ statusCode: 400, statusMessage: 'Asset ID is required' })
    }
    await removeProfileAsset(assetId)
    return { success: true }
  } catch (error: any) {
    console.error('Error removing profile asset:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to remove asset' })
  }
})
```

`server/api/profile/links.delete.ts`:

```ts
import { removeProfileLink } from '../../db/profile'

export default defineEventHandler(async (event) => {
  try {
    const linkId = Number(getQuery(event).id)
    if (!linkId) {
      throw createError({ statusCode: 400, statusMessage: 'Link ID is required' })
    }
    await removeProfileLink(linkId)
    return { success: true }
  } catch (error: any) {
    console.error('Error removing profile link:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to remove link' })
  }
})
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add server/api/profile.post.ts server/api/profile/photo.delete.ts server/api/profile/assets.delete.ts server/api/profile/links.delete.ts tests/unit/api/profile-api.test.ts
git commit -m "feat(profile): add profile update API endpoints"
```

---

### Task 8: useProjectFilters composable (search/filter/sort logic)

**Files:**
- Create: `app/composables/useProjectFilters.ts`
- Create: `tests/unit/composables/useProjectFilters.test.ts`

**Interfaces:**
- Consumes: `Project` type (existing).
- Produces: `filterProjects(projects: Project[], criteria: { search: string; categories: string[]; statuses: string[]; technologies: string[] }): Project[]`, `sortProjects(projects: Project[], sortBy: string): Project[]` with sortBy values: `created_at_desc` (default), `created_at_asc`, `updated_at_desc`, `updated_at_asc`, `name_asc`, `name_desc`.

Matching rules (port of board SearchFilters behavior): search matches name OR description case-insensitive; category filter matches project.category; status matches project.status (key); technologies intersects project.technologies (any).

- [ ] **Step 1: Write failing tests**

`tests/unit/composables/useProjectFilters.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { filterProjects, sortProjects } from '../../../app/composables/useProjectFilters'

const projects = [
  { id: 1, name: 'Alpha', description: 'api tool', category: 'Web', status: 'finished', technologies: ['vue'], created_at: '2026-01-01', updated_at: '2026-02-01', links: [], assets: [] },
  { id: 2, name: 'Beta', description: 'mobile app', category: 'Mobile', status: 'planning', technologies: ['react'], created_at: '2026-03-01', updated_at: '2026-04-01', links: [], assets: [] },
  { id: 3, name: 'Gamma', description: 'other', category: 'Web', status: 'inprogress', technologies: ['vue', 'node'], created_at: '2026-05-01', updated_at: '2026-01-15', links: [], assets: [] },
] as any

describe('filterProjects', () => {
  it('matches search on name and description', () => {
    expect(filterProjects(projects, { search: 'API', categories: [], statuses: [], technologies: [] }).map((p) => p.id)).toEqual([1])
    expect(filterProjects(projects, { search: 'alpha', categories: [], statuses: [], technologies: [] }).map((p) => p.id)).toEqual([1])
  })
  it('filters by category, status, technology (any-match)', () => {
    expect(filterProjects(projects, { search: '', categories: ['Web'], statuses: [], technologies: [] }).map((p) => p.id)).toEqual([1, 3])
    expect(filterProjects(projects, { search: '', categories: [], statuses: ['finished', 'planning'], technologies: [] }).map((p) => p.id)).toEqual([1, 2])
    expect(filterProjects(projects, { search: '', categories: [], statuses: [], technologies: ['node'] }).map((p) => p.id)).toEqual([3])
  })
  it('returns all when no criteria', () => {
    expect(filterProjects(projects, { search: '', categories: [], statuses: [], technologies: [] })).toHaveLength(3)
  })
})

describe('sortProjects', () => {
  it('sorts newest first by default and by name', () => {
    expect(sortProjects(projects, 'created_at_desc').map((p) => p.id)).toEqual([3, 2, 1])
    expect(sortProjects(projects, 'name_asc').map((p) => p.id)).toEqual([1, 2, 3])
    expect(sortProjects(projects, 'updated_at_asc').map((p) => p.id)).toEqual([3, 1, 2])
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- tests/unit/composables/useProjectFilters.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement app/composables/useProjectFilters.ts**

```ts
import type { Project } from '~/types'

export interface ProjectFilterCriteria {
  search: string
  categories: string[]
  statuses: string[]
  technologies: string[]
}

export function filterProjects(projects: Project[], criteria: ProjectFilterCriteria): Project[] {
  const search = criteria.search.trim().toLowerCase()
  return projects.filter((p) => {
    if (search && !(p.name.toLowerCase().includes(search) || (p.description || '').toLowerCase().includes(search))) return false
    if (criteria.categories.length && !criteria.categories.includes(p.category || '')) return false
    if (criteria.statuses.length && !criteria.statuses.includes(p.status || '')) return false
    if (criteria.technologies.length && !p.technologies.some((t) => criteria.technologies.includes(t))) return false
    return true
  })
}

export function sortProjects(projects: Project[], sortBy: string): Project[] {
  const copy = [...projects]
  switch (sortBy) {
    case 'created_at_asc':
      return copy.sort((a, b) => a.created_at.localeCompare(b.created_at))
    case 'updated_at_desc':
      return copy.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    case 'updated_at_asc':
      return copy.sort((a, b) => a.updated_at.localeCompare(b.updated_at))
    case 'name_asc':
      return copy.sort((a, b) => a.name.localeCompare(b.name))
    case 'name_desc':
      return copy.sort((a, b) => b.name.localeCompare(a.name))
    case 'created_at_desc':
    default:
      return copy.sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add app/composables/useProjectFilters.ts tests/unit/composables/useProjectFilters.test.ts
git commit -m "feat(projects): add filter and sort composable"
```

---

### Task 9: /projects page — dashboard, cards, tabs, reorder

**Files:**
- Modify: `package.json` (add vuedraggable)
- Create: `app/pages/projects.vue`
- Create: `app/components/projects/ProjectsDashboard.vue`
- Create: `app/components/projects/ProjectCardAdmin.vue`
- Create: `app/components/projects/ProjectReorderDialog.vue`
- Create: `app/components/projects/ProjectsSearchFilters.vue`

**Interfaces:**
- Consumes: `GET /api/projects?userId=` (Task 6), `GET /api/statuses` (Task 6), `POST /api/projects/update-sorting-orders` (Task 6), `POST /api/projects.toggle` (existing), `DELETE /api/projects?id=&userId=` (Task 6), `useProjectFilters` (Task 8), userStore (existing).
- Produces: `ProjectCardAdmin` emits `edit(project)`, `delete(project)`, `toggle(project)`, `settings(project)`; `ProjectReorderDialog` emits `save(ids: number[])`, `close`.

Port sources (read-only): board `Home.vue`, `ProjectCard.vue`, `ProjectReorder.vue`, `SearchFilters.vue`, `lib/projectUtils.ts` (getStatusName, getStatusColor, formatDate, getFileIcon, formatFileSize, isPreviewable — port these as functions inside `ProjectsDashboard.vue` or a new `app/composables/useProjectDisplay.ts`; choose `app/composables/useProjectDisplay.ts` for reuse by forms in Task 10).

- [ ] **Step 1: Add vuedraggable**

Run: `npm install vuedraggable@^4.1.0`
Expected: exits 0, package.json + lock update.

- [ ] **Step 2: Create app/composables/useProjectDisplay.ts**

Port display helpers from board `lib/projectUtils.ts` (adapt to @nuxt/ui):

```ts
import type { Project, ProjectAsset } from '~/types'

export function getStatusName(key?: string): string {
  const map: Record<string, string> = {
    planning: 'Planning', inprogress: 'In Progress', finished: 'Finished',
    onhold: 'On Hold', cancelled: 'Cancelled', notstarted: 'Not Started',
  }
  return key ? (map[key] || key) : 'Unknown'
}

export function getStatusColor(key?: string): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  switch (key) {
    case 'finished': return 'success'
    case 'inprogress': return 'info'
    case 'planning': return 'warning'
    case 'onhold': return 'warning'
    case 'cancelled': return 'error'
    default: return 'neutral'
  }
}

export function formatDate(value?: string): string {
  if (!value) return 'Present'
  const d = new Date(value)
  return isNaN(d.getTime()) ? value : d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

export function formatDateRange(start?: string, end?: string): string {
  return `${formatDate(start)} - ${formatDate(end)}`
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let size = bytes
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++ }
  return `${size.toFixed(1)} ${units[i]}`
}

export function isPreviewable(asset: ProjectAsset): boolean {
  return asset.type === 'images' || asset.type === 'videos'
}

export function getLinkIcon(type: string): string {
  switch (type) {
    case 'github': return 'i-lucide-github'
    case 'linkedin': return 'i-lucide-linkedin'
    default: return 'i-heroicons-globe-alt'
  }
}
```

- [ ] **Step 3: Create app/components/projects/ProjectCardAdmin.vue**

Card matching board ProjectCard + website_builder card styling (`bg-white dark:bg-gray-800 rounded-xl shadow-md border border-gray-200 dark:border-gray-700`). Key template (full component — implement exactly this shape, styling from board card adapted to dark: classes):

```vue
<script setup lang="ts">
import type { Project } from '~/types'
import { getStatusName, getStatusColor, formatDateRange, formatFileSize, isPreviewable, getLinkIcon } from '~/composables/useProjectDisplay'

const props = defineProps<{ project: Project }>()
const emit = defineEmits<{ (e: 'edit', p: Project): void; (e: 'delete', p: Project): void; (e: 'toggle', p: Project): void; (e: 'settings', p: Project): void }>()

const showMedia = ref(false)
const settings = computed(() => ({
  showDescription: props.project.settings?.show_description ?? true,
  showCategory: props.project.settings?.show_category ?? true,
  showStatus: props.project.settings?.show_status ?? true,
  showDates: props.project.settings?.show_dates ?? true,
  showTags: props.project.settings?.show_tags ?? true,
  showTechnologies: props.project.settings?.show_technologies ?? true,
  showLinks: props.project.settings?.show_links ?? true,
  showAssets: props.project.settings?.show_assets ?? true,
}))
</script>

<template>
  <UCard class="bg-white dark:bg-gray-800 rounded-xl shadow-md border border-gray-200 dark:border-gray-700">
    <template #header>
      <div class="flex items-start justify-between gap-2">
        <h3 class="font-semibold text-gray-900 dark:text-white">{{ project.name }}</h3>
        <div class="flex items-center gap-1">
          <UButton icon="i-heroicons-cog-6-tooth" size="xs" variant="ghost" @click="emit('settings', project)" />
          <UButton icon="i-heroicons-pencil-square" size="xs" variant="ghost" @click="emit('edit', project)" />
          <UButton icon="i-heroicons-trash" size="xs" variant="ghost" color="error" @click="emit('delete', project)" />
          <USwitch :model-value="!project.hide_on_website" size="sm" @update:model-value="emit('toggle', project)" />
        </div>
      </div>
    </template>
    <div class="space-y-3 text-sm">
      <div class="flex flex-wrap gap-2" v-if="settings.showCategory || settings.showStatus">
        <UBadge v-if="settings.showCategory && project.category" color="neutral" variant="subtle">{{ project.category }}</UBadge>
        <UBadge v-if="settings.showStatus" :color="getStatusColor(project.status)" variant="subtle">{{ getStatusName(project.status) }}</UBadge>
      </div>
      <p v-if="settings.showDescription && project.description" class="text-gray-600 dark:text-gray-400 line-clamp-3">{{ project.description }}</p>
      <p v-if="settings.showDates && (project.start_date || project.end_date)" class="text-gray-500 dark:text-gray-400 text-xs">
        {{ formatDateRange(project.start_date, project.end_date) }}
      </p>
      <div v-if="settings.showTechnologies && project.technologies.length" class="flex flex-wrap gap-1">
        <UBadge v-for="t in project.technologies" :key="t" color="info" variant="subtle">{{ t }}</UBadge>
      </div>
      <div v-if="settings.showAssets && project.assets.length" class="flex flex-wrap gap-2">
        <UButton
          v-for="a in project.assets.slice(0, 4)"
          :key="a.id"
          size="xs"
          variant="soft"
          :icon="isPreviewable(a) ? 'i-heroicons-eye' : 'i-heroicons-document'"
          @click="isPreviewable(a) ? (showMedia = true) : window.open(a.url, '_blank')"
        >
          {{ a.display_name }}
        </UButton>
      </div>
      <div v-if="settings.showLinks && project.links.length" class="flex flex-wrap gap-2">
        <UButton v-for="l in project.links" :key="l.url" size="xs" variant="outline" :icon="getLinkIcon(l.type)" @click="window.open(l.url, '_blank')">
          {{ l.title }}
        </UButton>
      </div>
    </div>
  </UCard>
  <div v-if="showMedia" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" @click="showMedia = false">
    <img
      v-if="project.assets.find(a => a.type === 'images')"
      :src="project.assets.find(a => a.type === 'images')!.url"
      class="max-h-[80vh] max-w-full rounded-lg"
      @click.stop
    />
  </div>
</template>
```

Note: board card had a full carousel media viewer — this simplified single-image modal is acceptable; multiple images render as separate thumbnail buttons.

- [ ] **Step 4: Create app/components/projects/ProjectsSearchFilters.vue**

```vue
<script setup lang="ts">
import type { Status } from '~/types'

defineProps<{ statuses: Status[]; categories: string[]; technologies: string[] }>()
const model = defineModel<{ search: string; categories: string[]; statuses: string[]; technologies: string[]; sortBy: string }>({ required: true })

let debounceTimer: ReturnType<typeof setTimeout> | undefined
const onSearch = (value: string) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => { model.value.search = value }, 300)
}
const toggleValue = (arr: string[], value: string) => {
  const next = arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
  return next
}
const sortOptions = [
  { label: 'Newest First', value: 'created_at_desc' },
  { label: 'Oldest First', value: 'created_at_asc' },
  { label: 'Recently Updated', value: 'updated_at_desc' },
  { label: 'Least Recently Updated', value: 'updated_at_asc' },
  { label: 'Name A-Z', value: 'name_asc' },
  { label: 'Name Z-A', value: 'name_desc' },
]
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UInput icon="i-heroicons-magnifying-glass" placeholder="Search projects..." class="w-64"
      :model-value="model.search" @update:model-value="onSearch" />
    <USelect v-model="model.sortBy" :items="sortOptions" class="w-48" />
    <UPopover>
      <UButton color="neutral" variant="outline" icon="i-heroicons-funnel">Filters</UButton>
      <template #panel>
        <div class="p-4 space-y-3 w-72">
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Categories</p>
            <div class="flex flex-wrap gap-1">
              <UBadge v-for="c in categories" :key="c" :color="model.categories.includes(c) ? 'primary' : 'neutral'"
                variant="subtle" class="cursor-pointer" @click="model.categories = toggleValue(model.categories, c)">{{ c }}</UBadge>
            </div>
          </div>
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Status</p>
            <div class="flex flex-wrap gap-1">
              <UBadge v-for="s in statuses" :key="s.key" :color="model.statuses.includes(s.key) ? 'primary' : 'neutral'"
                variant="subtle" class="cursor-pointer" @click="model.statuses = toggleValue(model.statuses, s.key)">{{ s.name }}</UBadge>
            </div>
          </div>
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Technologies</p>
            <div class="flex flex-wrap gap-1">
              <UBadge v-for="t in technologies" :key="t" :color="model.technologies.includes(t) ? 'primary' : 'neutral'"
                variant="subtle" class="cursor-pointer" @click="model.technologies = toggleValue(model.technologies, t)">{{ t }}</UBadge>
            </div>
          </div>
          <UButton size="xs" variant="ghost" @click="model.search = ''; model.categories = []; model.statuses = []; model.technologies = []">Clear All</UButton>
        </div>
      </template>
    </UPopover>
  </div>
</template>
```

- [ ] **Step 5: Create app/components/projects/ProjectReorderDialog.vue**

```vue
<script setup lang="ts">
import draggable from 'vuedraggable'
import type { Project } from '~/types'

const props = defineProps<{ projects: Project[] }>()
const emit = defineEmits<{ (e: 'save', ids: number[]): void; (e: 'close'): void }>()

const list = ref<Project[]>([...props.projects])
const dirty = computed(() => list.value.map((p) => p.id).join(',') !== props.projects.map((p) => p.id).join(','))
const saving = ref(false)

const save = async () => {
  saving.value = true
  emit('save', list.value.map((p) => p.id))
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-2xl p-6">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Reorder Projects</h3>
      <draggable v-model="list" item-key="id" handle=".drag-handle" class="space-y-2">
        <template #item="{ element, index }">
          <div class="flex items-center gap-3 bg-gray-50 dark:bg-gray-900 rounded-lg p-3 border border-gray-200 dark:border-gray-700">
            <UIcon name="i-heroicons-bars-3" class="drag-handle cursor-grab text-gray-400" />
            <span class="text-xs text-gray-400 w-6">{{ index + 1 }}</span>
            <div class="flex-1 min-w-0">
              <p class="font-medium text-gray-900 dark:text-white truncate">{{ element.name }}</p>
              <p class="text-xs text-gray-500 dark:text-gray-400 truncate">{{ element.category }}</p>
            </div>
          </div>
        </template>
      </draggable>
      <p v-if="!list.length" class="text-sm text-gray-500 dark:text-gray-400 text-center py-6">No public projects to reorder</p>
      <div class="flex justify-end gap-3 mt-4">
        <UButton color="neutral" variant="outline" :disabled="saving" @click="emit('close')">Cancel</UButton>
        <UButton color="primary" :disabled="!dirty || saving" :loading="saving" @click="save">Save Order</UButton>
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 6: Create app/components/projects/ProjectsDashboard.vue**

State: `projects` (from `GET /api/projects`), `statuses` (`GET /api/statuses`), `filters` model, tabs (Hidden = `hide_on_website === true`, Public = `=== false`), reorder dialog for public list, DeleteConfirmModal for delete (`delete-api` pattern requires query params — DeleteConfirmModal DELETE call passes only `{ id }` query; instead implement local delete via `$fetch`), ProjectsForm/ProjectsEditForm overlays (created in Task 10 — render via Nuxt lazy components so this task builds standalone: use `LazyFormsProjectsForm` / `LazyFormsProjectsEditForm`, never bare auto-imports).

Key script:

```ts
const userStore = useUserStore()
const toast = useToast()

const projects = ref<Project[]>([])
const statuses = ref<Status[]>([])
const loading = ref(true)
const filters = ref({ search: '', categories: [], statuses: [], technologies: [], sortBy: 'created_at_desc' })
const activeTab = ref<'public' | 'hidden'>('public')

const publicProjects = computed(() => sortProjects(filterProjects(projects.value.filter((p) => !p.hide_on_website), filters.value), filters.value.sortBy))
const hiddenProjects = computed(() => sortProjects(filterProjects(projects.value.filter((p) => p.hide_on_website), filters.value), filters.value.sortBy))
const allCategories = computed(() => [...new Set(projects.value.map((p) => p.category).filter(Boolean) as string[])])
const allTechnologies = computed(() => [...new Set(projects.value.flatMap((p) => p.technologies))])

const fetchData = async () => {
  loading.value = true
  try {
    const userId = userStore.user?.id
    if (!userId) return
    const [projRes, statusRes] = await Promise.all([
      $fetch('/api/projects', { query: { userId } }),
      $fetch('/api/statuses'),
    ])
    projects.value = (projRes as any).data || []
    statuses.value = (statusRes as any).data || []
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)

const showForm = ref(false)
const editing = ref<Project | null>(null)
const showReorder = ref(false)

const toggleVisibility = async (project: Project) => {
  try {
    await $fetch('/api/projects.toggle', { method: 'POST', body: { id: project.id } })
    await fetchData()
  } catch (e: any) {
    toast.add({ title: 'Failed to toggle visibility', description: e.data?.statusMessage || e.message, color: 'error' })
  }
}

const confirmDelete = async (project: Project) => {
  try {
    const userId = userStore.user?.id
    await $fetch('/api/projects', { method: 'DELETE', query: { id: project.id, userId } })
    toast.add({ title: 'Project deleted', color: 'success' })
    await fetchData()
  } catch (e: any) {
    toast.add({ title: 'Failed to delete project', description: e.data?.statusMessage || e.message, color: 'error' })
  }
}

const saveOrder = async (ids: number[]) => {
  try {
    const userId = userStore.user?.id
    await $fetch('/api/projects/update-sorting-orders', { method: 'POST', body: { userId, projectIds: ids } })
    toast.add({ title: 'Order saved', color: 'success' })
    showReorder.value = false
    await fetchData()
  } catch (e: any) {
    toast.add({ title: 'Failed to save order', description: e.data?.statusMessage || e.message, color: 'error' })
  }
}
```

Template: header ("Manage Projects", Preview Website → `/preview/{{ templateIdentifier }}` via `useFetch` of `/api/templates` + `/api/user-preferences` — simpler: link to `/preview` index? Existing route is `/preview/[template]`. Fetch user's selected template: `GET /api/user-preferences?userId=` then `navigateTo(`/preview/${templateName}`)`), `[New Project]` button → `showForm = true`. Then ProjectsSearchFilters, tab buttons, grid of ProjectCardAdmin (`md:grid-cols-2 lg:grid-cols-3`), empty states, ProjectReorderDialog when `showReorder`, DeleteConfirmModal wired to `confirmDelete`, `LazyFormsProjectsForm` overlay when `showForm` (`@save="fetchData"`, `@close="showForm = false"`), `LazyFormsProjectsEditForm` when `editing`.

- [ ] **Step 7: Create app/pages/projects.vue**

```vue
<script setup lang="ts">
import ProjectsDashboard from '~/components/projects/ProjectsDashboard.vue'

onMounted(() => {
  useUserStore().fetchUser()
})
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 py-8">
    <ProjectsDashboard />
  </div>
</template>
```

(Default layout wraps it — Navbar + Footer via layouts/default.vue.)

- [ ] **Step 8: Manual smoke test**

Run: `npm run dev`, visit `http://localhost:3000/projects`
Expected: page renders, projects list loads (if DB reachable), filters/sort/tabs work, toggle + delete work, reorder dialog drags.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json app/composables/useProjectDisplay.ts app/pages/projects.vue app/components/projects/
git commit -m "feat(projects): add projects dashboard page with filters, tabs and reorder"
```

---

### Task 10: Project create/edit forms + preview settings

**Files:**
- Create: `app/components/forms/ProjectsForm.vue`
- Create: `app/components/forms/ProjectsEditForm.vue`
- Create: `app/components/modals/PreviewSettingsModal.vue`

**Interfaces:**
- Consumes: `GET /api/statuses`, `POST /api/upload` (`fileType: 'project-asset'`), `POST /api/projects`, `PUT /api/projects?id=`, `useProjectDisplay` (Task 9).
- Produces: `ProjectsForm` emits `save`, `close`; `ProjectsEditForm` emits `updated`, `close` (matching SkillsForm/SkillEditForm naming).

Pattern to copy: `SkillsForm.vue` + `CertificationForm.vue` (zod schema, fixed overlay `max-w-4xl`, error box, toast, `emit('save')/emit('close')`).

- [ ] **Step 1: Create app/components/modals/PreviewSettingsModal.vue**

```vue
<script setup lang="ts">
const model = defineModel<{ showDescription: boolean; showCategory: boolean; showStatus: boolean; showDates: boolean; showTags: boolean; showTechnologies: boolean; showLinks: boolean; showAssets: boolean }>({ required: true })
const emit = defineEmits<{ (e: 'close'): void }>()

const rows = [
  { key: 'showDescription', label: 'Show Description' },
  { key: 'showCategory', label: 'Show Category' },
  { key: 'showStatus', label: 'Show Status' },
  { key: 'showDates', label: 'Show Dates' },
  { key: 'showTags', label: 'Show Tags' },
  { key: 'showTechnologies', label: 'Show Technologies' },
  { key: 'showLinks', label: 'Show Links' },
  { key: 'showAssets', label: 'Show Assets' },
] as const
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-md p-6">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Customize Project Preview</h3>
      <div class="space-y-2">
        <div v-for="row in rows" :key="row.key" class="flex items-center justify-between py-1">
          <span class="text-sm text-gray-700 dark:text-gray-300">{{ row.label }}</span>
          <USwitch v-model="model[row.key]" size="sm" />
        </div>
      </div>
      <div class="flex justify-end mt-4">
        <UButton color="neutral" variant="outline" @click="emit('close')">Close</UButton>
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 2: Create app/components/forms/ProjectsForm.vue**

Overlay `max-w-4xl`. Schema:

```ts
const schema = z.object({
  name: z.string().min(1, 'Project name is required'),
  description: z.string().optional(),
  categoryName: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  statusKey: z.string().min(1, 'Status is required'),
})
```

State extras (not in zod): `tags: string[]`, `technologies: string[]`, `links: { title: string; url: string }[]`, `assets: UploadedAsset[]` (each `{ url, display_name, size, mime_type, type }`), `settings` (8 booleans default true).

Form fields (copy structure + labels from board CreateProject.vue, using UFormField/UInput/USelect/UTextarea):
- Project Information: name*, category (creatable: UInput + datalist of existing categories from `$fetch('/api/categories')` — existing endpoint returns skill categories! Check: `categories.get.ts` returns SKILL categories. Project categories come from `projects` payload in dashboard. Simplest: pass existing project category names into form as prop `existingCategories: string[]`; use plain UInput with suggestions via `<datalist>`), description
- Project Timeline: start/end date (UPopover+UCalendar pattern from EducationForm), Current Status (USelect from `/api/statuses`)
- Tags & Technologies: two UInput rows with "Add" button appending UBbadge chips (board combobox port simplified)
- Links: quick-add buttons "Github URL" (title 'Github') and "Project Demo" (title 'Project Demo') + custom title/url inputs; chips removable; auto `https://` prefix if missing
- Assets: UFileUpload multiple; per file: `POST /api/upload` with `fileType: 'project-asset'`; chips with name, size (`formatFileSize`), preview eye for images/videos, remove (no server call until saved)

Submit:
```ts
const onSubmit = async () => {
  loading.value = true
  error.value = ''
  try {
    const userId = userStore.user?.id
    if (!userId) throw new Error('User not authenticated')
    const uploaded = await Promise.all(assets.value.filter((a) => !a.url).map(async (f) => {
      const form = new FormData()
      form.append('file', f.file)
      form.append('username', userStore.user!.username)
      form.append('fileType', 'project-asset')
      const res = await $fetch('/api/upload', { method: 'POST', body: form })
      return { url: res.url, display_name: f.file.name, size: f.file.size, mime_type: f.file.type, type: res.type }
    }))
    await $fetch('/api/projects', {
      method: 'POST',
      body: {
        userId, name: state.name, description: state.description, categoryName: state.categoryName,
        startDate: state.startDate, endDate: state.endDate, statusKey: state.statusKey,
        tags: tags.value, technologies: technologies.value, links: links.value,
        assets: [...assets.value.filter((a) => a.url).map((a) => ({ url: a.url, display_name: a.display_name, size: a.size, mime_type: a.mime_type, type: a.type })), ...uploaded],
        settings: settings.value,
      },
    })
    toast.add({ title: 'Project created', color: 'success' })
    emit('save')
  } catch (e: any) {
    error.value = e.data?.statusMessage || e.message
  } finally {
    loading.value = false
  }
}
```

Edit variant `ProjectsEditForm.vue`: same form, props `project: Project`; prefills from `project` incl. `settings` (snake_case keys `show_description` etc. → camel), existing assets (delete chip → removed from list → server diff-deletes via `syncAssets`), submit `PUT /api/projects?id=${project.id}`.

- [ ] **Step 3: Wire into ProjectsDashboard (Task 9 file)**

In `ProjectsDashboard.vue`: add `const showPreviewSettings = ref<Project | null>(null)`, render `PreviewSettingsModal` bound to the selected project's settings with a local save that calls `PUT /api/projects?id=` with unchanged other fields (fetch full project first, patch settings only, call same `$fetch`), emit toast on success.

- [ ] **Step 4: Manual smoke test**

Create a project with a file upload, edit it, toggle preview settings, verify card + `/preview/[template]` respect state.

- [ ] **Step 5: Commit**

```bash
git add app/components/forms/ProjectsForm.vue app/components/forms/ProjectsEditForm.vue app/components/modals/PreviewSettingsModal.vue app/components/projects/ProjectsDashboard.vue
git commit -m "feat(projects): add project create/edit forms with preview settings"
```

---

### Task 11: ProfileForm + editable UserInfo

**Files:**
- Create: `app/components/forms/ProfileForm.vue`
- Modify: `app/components/sections/UserInfo.vue`

**Interfaces:**
- Consumes: `POST /api/profile`, `DELETE /api/profile/photo`, `DELETE /api/profile/assets`, `DELETE /api/profile/links`, `POST /api/upload` (`fileType: 'profile-photo'` / `'profile-document'`).
- Produces: `ProfileForm` emits `updated(profile: UserProfile)`, `close`.

- [ ] **Step 1: Create app/components/forms/ProfileForm.vue**

Port of board EditProfile.vue fields in website_builder form language (overlay `max-w-2xl`):
- Photo: UAvatar 120px + `[Upload/Change Photo]` (UFileUpload single → `/api/upload` `fileType: 'profile-photo'` → state.photoUrl) + `[Remove Photo]` (immediate `DELETE /api/profile/photo?userId=`)
- Personal: Full Name*, Designation, Bio (UTextarea, 1000 char counter via `:maxlength`)
- Address: Street, City, Province/State, Country
- Links: quick-add LinkedIn / GitHub / Portfolio inputs + custom Link Title/URL; existing links listed with delete (immediate `DELETE /api/profile/links?id=`)
- Documents: three upload cards — Resume/CV (display_name 'Resume'), Cover Letter (display_name 'Cover Letter'), Other Documents (multiple, display_name = file name). Existing docs listed with download + delete (immediate `DELETE /api/profile/assets?id=`); newly selected docs uploaded on submit like Task 10 assets

Submit: `POST /api/profile` with `{ userId, name, designation, bio, street, city, province, country, photoUrl, links, documents }`. Zod schema validates name min 1 + URL format for links.

- [ ] **Step 2: Modify app/components/sections/UserInfo.vue**

- Remove `window.open('https://admin.projectsboard.live', '_blank')` calls (lines ~26-33, 54-61, 93-100, 124-131, 167).
- Add "Edit Profile" UButton in card header → `showProfileForm = true`.
- Render `<FormsProfileForm v-if="showProfileForm" :profile="userProfile" @updated="handleProfileUpdated" @close="showProfileForm = false" />`.
- `handleProfileUpdated`: `emit('updated', updated)` and update local prop display via parent refetch — parent YourContent already refetches after updates via its `$fetch('/api/projectsboard')` refresh pattern; reuse `@updated` wiring.
- Documents list: add delete UButton per doc → `$fetch('/api/profile/assets', { method: 'DELETE', query: { id: doc.id } })` + toast + `emit('updated')` (parent refetch).

- [ ] **Step 3: Manual smoke test**

Edit name/photo/links/docs from dashboard, verify website preview + built website update, photo appears in navbar avatar after refetch.

- [ ] **Step 4: Commit**

```bash
git add app/components/forms/ProfileForm.vue app/components/sections/UserInfo.vue
git commit -m "feat(profile): add editable profile form to dashboard"
```

---

### Task 12: Navigation wiring + dashboard cleanup

**Files:**
- Modify: `app/components/Navbar.vue`
- Modify: `app/components/YourContent.vue`
- Modify: `app/components/sections/Projects.vue`

- [ ] **Step 1: Navbar link**

In `Navbar.vue`, after the Dashboard UButton, add:

```vue
<UButton
  to="/projects"
  variant="ghost"
  color="neutral"
  class="text-gray-700 dark:text-gray-300"
  icon="i-heroicons-squares-2x2"
>
  Projects
</UButton>
```

Also add `/projects` to the mobile items computed list.

- [ ] **Step 2: YourContent addItem routing**

In `YourContent.vue` `addItem(section)` (around line 310): change the `'projects'` branch to `navigateTo('/projects')` instead of opening ProjectsBoardModal. Remove `projectsBoardSection`/`showProjectsBoardModal` state + modal markup (lines ~179-183, 308-311, 519-520, 635-637) and the `ModalsProjectsBoardModal` import/usage.

- [ ] **Step 3: Projects.vue section**

`app/components/sections/Projects.vue`: change empty state "Add your project" link to `navigateTo('/projects')` (button instead of external `<a>` to admin.projectsboard.live, line ~70 in YourContent actually — the empty-state copy lives in YourContent.vue line 70; fix it there: `<UButton @click="navigateTo('/projects')">Go to Projects</UButton>`).

- [ ] **Step 4: Manual smoke test**

Dashboard → "+" on Projects accordion → lands on /projects. Navbar shows Projects link on desktop + mobile.

- [ ] **Step 5: Commit**

```bash
git add app/components/Navbar.vue app/components/YourContent.vue app/components/sections/Projects.vue
git commit -m "feat(nav): wire projects page into navigation"
```

---

### Task 13: Templates respect preview settings + sorting + data cleanup

**Files:**
- Modify: `app/composables/useTemplateData.ts`
- Modify: `server/db/getProjectsBoardData.ts` (drop `is_public` filters)
- Modify: `app/components/templates/Astra.vue`, `Orion.vue`, `Nebula.vue`, `Zenith.vue`, `Nova.vue`, `Titan.vue`

**Interfaces:**
- Consumes: `ProcessedTemplateData` (existing); project rows now carry `settings` (snake_case keys) from `getProjectsBoardData`/`getPublicWebsiteData`.

- [ ] **Step 1: useTemplateData.ts — pass settings through + drop projects_board_url**

In `processTemplateData`:
- Project mapping (lines ~67-100): keep each project object as-is (already includes `settings` from backend); add normalized helper on the processed project: `settingsOn: (key) => project.settings?.[key] !== false` — simpler: map settings to camelCase once:

```ts
const normalizeSettings = (p: any) => ({
  showDescription: p.settings?.show_description !== false,
  showCategory: p.settings?.show_category !== false,
  showStatus: p.settings?.show_status !== false,
  showDates: p.settings?.show_dates !== false,
  showTags: p.settings?.show_tags !== false,
  showTechnologies: p.settings?.show_technologies !== false,
  showLinks: p.settings?.show_links !== false,
  showAssets: p.settings?.show_assets !== false,
})
```

Add to each processed project: `settings: normalizeSettings(p)`.
- Remove `projects_board_url` construction (lines ~114-133, the `fullProjectsBoardUrl`/`projects_board_url` assignments).

- [ ] **Step 2: getProjectsBoardData.ts — stop filtering on is_public**

`is_public` is dead (visibility = `hide_on_website` only, per spec). Remove it from both project queries.

Run: `grep -n "is_public" server/db/getProjectsBoardData.ts`
Expected: 2 hits — one in each function's projects subquery WHERE clause.

In both WHERE clauses (main `getProjectsBoardData` and `getPublicWebsiteData`), change:

```sql
WHERE pr.is_public = TRUE AND pr.hide_on_website = FALSE
```

to:

```sql
WHERE pr.hide_on_website = FALSE
```

If exact spacing differs, edit the matched lines to keep only the `hide_on_website = FALSE` condition. Verify: `grep -n "is_public" server/db/getProjectsBoardData.ts` returns 0 hits.

- [ ] **Step 3: Template gating**

For each template, find its project-render block (Astra.vue ~lines 250-350; others per agent map: Orion ~577, Nebula ~396/482, Zenith ~279-308, Nova ~261, Titan ~363 — locate with `grep -n "project" <file> | head`). Wrap each section in the project loop with its setting:

```vue
<p v-if="project.settings.showDescription" class="...">{{ project.description }}</p>
<div v-if="project.settings.showTechnologies && project.technologies.length" class="...">...</div>
<!-- etc. for category, status, dates, tags, links, assets -->
```

Defaults: since `normalizeSettings` guarantees booleans, plain `v-if="project.settings.showX"` is safe. Verify each template compiles: `npm run dev` and open `/preview/<TemplateName>` per template.

- [ ] **Step 4: Verify sorting**

`getProjectsBoardData.ts` (lines 166-175 area) already orders `pr.sorting_order ASC, pr.created_at DESC` — confirm both functions (line 169 + line 491 regions). No change needed if present.

- [ ] **Step 5: Commit**

```bash
git add app/composables/useTemplateData.ts server/db/getProjectsBoardData.ts app/components/templates/
git commit -m "feat(templates): respect project preview settings and sorting"
```

---

### Task 14: Remove Projects Board traces

**Files:**
- Delete: `app/components/modals/ProjectsBoardModal.vue`, `app/components/modals/ProjectsBoardInfoModal.vue`
- Delete: `linkprojectsboard.txt`
- Modify: `nuxt.config.ts` (drop `projectsboardDomain`), `.env`, `.env.example`, `.env.prod` (drop `PROJECTS_BOARD_DOMAIN`)

- [ ] **Step 1: Grep for leftovers**

Run: `grep -rn "projectsboard" app/ server/ nuxt.config.ts --include="*.vue" --include="*.ts" | grep -v projectsBoardData`
Expected after this task: only `projectsboard.get.ts` file name + `/api/projectsboard` endpoint references remain (kept deliberately).

Any remaining `admin.projectsboard.live` hits in components not yet handled by Task 12 (e.g. `Technologies.vue`, `Certifications.vue`, `index.vue`) — remove them in this step too: replace links with `/projects` navigation or plain text per context.

- [ ] **Step 2: Delete files**

```bash
rm app/components/modals/ProjectsBoardModal.vue app/components/modals/ProjectsBoardInfoModal.vue linkprojectsboard.txt
```

- [ ] **Step 3: Config cleanup**

`nuxt.config.ts`: remove `projectsboardDomain: process.env.PROJECTS_BOARD_DOMAIN,` from `public` runtimeConfig (keep `webbstyleDomain`). `.env` / `.env.example` / `.env.prod`: remove `PROJECTS_BOARD_DOMAIN=...` lines. (These files hold secrets — edit only that line; never print contents.)

- [ ] **Step 4: Verify**

Run: `npm run build 2>&1 | tail -5`
Expected: build succeeds, no `projectsboardDomain` type errors.

- [ ] **Step 5: Commit**

```bash
git add -A app/components/modals/ nuxt.config.ts .env .env.example .env.prod
git rm linkprojectsboard.txt 2>/dev/null || git add linkprojectsboard.txt
git commit -m "chore: remove projects board traces"
```

---

### Task 15: E2E smoke (Playwright, gated on running stack)

**Files:**
- Create: `e2e/projects.spec.ts` (run manually; NOT part of `npm test`)
- Modify: `package.json` (optional script `test:e2e`)

**Prerequisite:** running stack via `docker-compose --profile dev up -d` (app on :3000) AND Authentik proxy in front (auth headers required). If proxy unavailable, SKIP this task and note it in the PR.

- [ ] **Step 1: Install Playwright**

Run: `npm install -D @playwright/test && npx playwright install chromium`

- [ ] **Step 2: Create e2e/projects.spec.ts**

```ts
import { test, expect } from '@playwright/test'

// Requires Authentik header auth in front of the app. Set base URL + auth headers via extraHTTPHeaders.
test.describe('projects management', () => {
  test.use({
    baseURL: 'http://localhost:3000',
    extraHTTPHeaders: {
      'x-username': process.env.E2E_USERNAME || 'demo',
      'x-authentik-email': process.env.E2E_EMAIL || 'demo@example.com',
      'x-authentik-name': 'Demo User',
    },
  })

  test('create project and see it on dashboard', async ({ page }) => {
    await page.goto('/projects')
    await page.getByRole('button', { name: 'New Project' }).click()
    await page.getByLabel('Project name').fill(`E2E Project ${Date.now()}`)
    await page.getByLabel('Description').fill('created by e2e')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('Project created')).toBeVisible()
    await expect(page.getByText('created by e2e')).toBeVisible()
  })

  test('profile form opens from dashboard and saves', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Edit Profile' }).click()
    await page.getByLabel('Designation').fill('E2E Engineer')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('E2E Engineer')).toBeVisible()
  })
})
```

- [ ] **Step 3: Run**

Run: `npx playwright test e2e/projects.spec.ts --reporter=list`
Expected: both pass. If auth headers don't reach the app (proxy misconfig), record exact failure in PR description; do not debug infra here.

- [ ] **Step 4: Commit**

```bash
git add e2e/projects.spec.ts package.json package-lock.json
git commit -m "test(e2e): add projects and profile smoke tests"
```

---

## Self-Review Notes

- Spec coverage: public-pages-death (no tasks needed — nothing to build), user controls only (Tasks 3-12), documents full port (Tasks 4, 5, 7, 11), reorder for website (Tasks 3, 9, 13 sorting), full dashboard (Tasks 8, 9), 8 preview toggles (Tasks 3, 10, 13), new Projects tab (Tasks 9, 12). Cleanup (Task 14). Testing (Tasks 1-15 inline).
- Type consistency: `ProjectInput`/`ProfileUpdateInput` (Task 2) used in Tasks 3/4/6/7; `useProjectDisplay` helpers consumed by Tasks 9/10; `minioConfig` shape `{ publicUrl, bucket }` used in Tasks 3/4/5.
- Known pre-existing dirty files (`server/db/db.ts`, `nuxt.config.ts`, `package.json`, `package-lock.json`) are modified only additively; Task 14 touches nuxt.config.ts/env — preserve all other lines.
