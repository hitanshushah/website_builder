import { query } from './db'
import { deleteFile, minioConfig } from '../minio/client'
import type { Project, ProjectInput, ProjectLinkInput, ProjectAssetInput, Status } from '../../app/types'

export async function toggleHideOnWebsite(projectId: number): Promise<Project> {
  const sql = `
    UPDATE projects 
    SET hide_on_website = NOT COALESCE(hide_on_website, false), updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING id, key, name, description, start_date, end_date, is_public, hide_on_website, sorting_order, created_at, updated_at
  `

  const result = await query<Project>(sql, [projectId])

  if (result.length === 0) {
    throw new Error('Project not found or already deleted')
  }

  return result[0]
}

// ---------- helpers ----------

// Matches the Laravel board's convention exactly:
// strtolower(str_replace(' ', '_', $name)) — lowercase, spaces become underscores.
export function slugify(name: string): string {
  return name.toLowerCase().replace(/ /g, '_')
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

// NOTE: categories.key has NO unique constraint in the shared schema, so
// ON CONFLICT is not possible here — select-then-insert like the Laravel board.
async function getOrCreateProjectCategory(userId: number, name: string): Promise<number> {
  const key = slugify(name)
  const found = await query<{ id: number }>(
    `SELECT id FROM categories WHERE key = $1 LIMIT 1`,
    [key]
  )
  if (found.length > 0) return found[0]!.id

  const inserted = await query<{ id: number }>(
    `INSERT INTO categories (name, key, is_active, user_id) VALUES ($1, $2, true, $3) RETURNING id`,
    [name, key, userId]
  )
  return inserted[0]!.id
}

async function getOrCreateTypeId(table: 'link_types' | 'asset_types', key: string, name: string): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM ${table} WHERE key = $1`, [key])
  if (found.length > 0) return found[0]!.id
  const inserted = await query<{ id: number }>(`INSERT INTO ${table} (name, key) VALUES ($1, $2) RETURNING id`, [name, key])
  return inserted[0]!.id
}

// tags table stores board-style JSON: one row per project per type, JSON array
// encoded into name/slug, linked to the project through the taggables morph.
// taggables.tag_id cascades on tag delete, so no explicit taggables cleanup needed.
async function syncTags(userId: number, projectId: number, type: 'tag' | 'technology', values: string[]) {
  await query(`DELETE FROM tags WHERE project_id = $1 AND user_id = $2 AND type = $3`, [projectId, userId, type])
  if (!values.length) return
  const json = JSON.stringify(values)
  const inserted = await query<{ id: number }>(
    `INSERT INTO tags (name, slug, type, order_column, user_id, project_id, created_at, updated_at) VALUES ($1, $1, $2, 1, $3, $4, NOW(), NOW()) RETURNING id`,
    [json, type, userId, projectId]
  )
  await query(
    `INSERT INTO taggables (tag_id, taggable_id, taggable_type) VALUES ($1, $2, $3)`,
    [inserted[0]!.id, projectId, 'App\\Models\\Project']
  )
}

async function syncLinks(projectId: number, links: ProjectLinkInput[]) {
  await query(`DELETE FROM links WHERE linkable_id = $1 AND linkable_type = 'App\\Models\\Project'`, [projectId])
  for (const link of links) {
    const typeKey = determineLinkType(link.title)
    const typeId = await getOrCreateTypeId('link_types', typeKey, typeKey)
    await query(
      `INSERT INTO links (key, linkable_id, linkable_type, name, url, link_type_id, created_at, updated_at) VALUES ($1, $2, 'App\\Models\\Project', $3, $4, $5, NOW(), NOW())`,
      [typeKey, projectId, link.title, link.url, typeId]
    )
  }
}

function objectKeyFromUrl(url: string): string {
  const prefix = `${minioConfig.publicUrl}/${minioConfig.bucket}/`
  return url.startsWith(prefix) ? url.slice(prefix.length) : url
}

// assets.filename stores the full public MinIO URL; removed rows are hard-deleted
// and their MinIO object is removed (best effort, errors logged not thrown).
// Rows whose filename is still submitted survive the delete pass and must NOT be
// re-inserted: every save PUTs the full asset list, so re-inserting the kept
// filenames would append a duplicate row per asset on each save (and deleting
// one of the twins then hard-deletes the MinIO object the other one points at).
async function syncAssets(projectId: number, assets: ProjectAssetInput[], existingAssetUrls: string[]) {
  const current = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Project' AND deleted_at IS NULL`,
    [projectId]
  )
  const keptFilenames = new Set<string>()
  const submittedUrls = new Set(existingAssetUrls)
  for (const row of current) {
    if (submittedUrls.has(row.filename)) keptFilenames.add(row.filename)
    else {
      await deleteFile(minioConfig.bucket, objectKeyFromUrl(row.filename)).catch((e: unknown) => console.error('MinIO delete failed', e))
      await query(`DELETE FROM assets WHERE id = $1`, [row.id])
    }
  }
  for (const asset of assets) {
    if (keptFilenames.has(asset.url)) continue // already stored — keep the existing row
    const typeKey = asset.type || determineAssetType(asset.url.split('/').pop() || '', asset.mime_type)
    const typeId = await getOrCreateTypeId('asset_types', typeKey, typeKey)
    await query(
      `INSERT INTO assets (assetable_id, assetable_type, display_name, filename, asset_type_id, is_active, created_at, updated_at) VALUES ($1, 'App\\Models\\Project', $2, $3, $4, true, NOW(), NOW())`,
      [projectId, asset.display_name, asset.url, typeId]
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
                         WHERE t.project_id = pr.id AND t.type = 'technology' AND t.user_id = $1),
        'tags', (SELECT COALESCE(to_jsonb(array_agg(DISTINCT value)), '[]'::jsonb)
                 FROM tags t, LATERAL jsonb_array_elements_text(t.name::jsonb) AS value
                 WHERE t.project_id = pr.id AND t.type = 'tag' AND t.user_id = $1)
    ) AS project
    FROM projects pr
    LEFT JOIN categories c ON pr.category_id = c.id
    LEFT JOIN status s ON pr.status_id = s.id
    WHERE pr.id = $2 AND pr.deleted_at IS NULL`,
    [userId, projectId]
  )
  if (rows.length === 0) throw new Error('Project not found')
  return rows[0]!.project
}

// ---------- public functions ----------

export async function getActiveStatuses(): Promise<Status[]> {
  return query<Status>(`SELECT id, name, key FROM status WHERE is_active = true ORDER BY id`)
}

export async function getAllProjects(userId: number): Promise<Project[]> {
  // Same shape as getProjectsBoardData's project subquery, but NO visibility
  // filters — the management dashboard must see hidden projects too.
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
                         WHERE t.project_id = pr.id AND t.type = 'technology' AND t.user_id = $1),
        'tags', (SELECT COALESCE(to_jsonb(array_agg(DISTINCT value)), '[]'::jsonb)
                 FROM tags t, LATERAL jsonb_array_elements_text(t.name::jsonb) AS value
                 WHERE t.project_id = pr.id AND t.type = 'tag' AND t.user_id = $1)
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

// Status is optional (the board stored NULL); an unknown key is still an error.
async function resolveStatusId(statusKey?: string | null): Promise<number | null> {
  if (!statusKey) return null
  const rows = await query<{ id: number }>(`SELECT id FROM status WHERE key = $1 AND is_active = true`, [statusKey])
  if (rows.length === 0) throw new Error('Invalid status')
  return rows[0]!.id
}

export async function createProject(input: ProjectInput): Promise<Project> {
  if (!input.userId || !input.name) throw new Error('Project name and user ID are required')

  const statusId = await resolveStatusId(input.statusKey)

  const categoryId = input.categoryName ? await getOrCreateProjectCategory(input.userId, input.categoryName) : null
  const key = `${slugify(input.name)}-${Date.now()}`

  const nextOrder = await query<{ n: number }>(
    `SELECT COALESCE(MAX(sorting_order), 0) + 1 AS n FROM projects WHERE user_id = $1 AND deleted_at IS NULL`,
    [input.userId]
  )

  const inserted = await query<Project>(
    `INSERT INTO projects (key, name, description, start_date, end_date, status_id, category_id, user_id, is_public, sorting_order, hide_on_website, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9, false, NOW(), NOW())
     RETURNING id, key, name, description, start_date, end_date, is_public, hide_on_website, sorting_order, created_at, updated_at`,
    [key, input.name, input.description || null, input.startDate || null, input.endDate || null, statusId, categoryId, input.userId, nextOrder[0]!.n]
  )
  const projectId = inserted[0]!.id

  const s = input.settings
  await query(
    `INSERT INTO project_settings (project_id, user_id, show_description, show_category, show_status, show_dates, show_tags, show_technologies, show_links, show_assets, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())`,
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

  const statusId = await resolveStatusId(input.statusKey)

  const categoryId = input.categoryName ? await getOrCreateProjectCategory(input.userId, input.categoryName) : null

  await query(
    `UPDATE projects SET name = $1, description = $2, start_date = $3, end_date = $4, status_id = $5, category_id = $6, updated_at = NOW()
     WHERE id = $7 AND user_id = $8`,
    [input.name, input.description || null, input.startDate || null, input.endDate || null, statusId, categoryId, projectId, input.userId]
  )

  const s = input.settings
  await query(
    `UPDATE project_settings SET show_description = $1, show_category = $2, show_status = $3, show_dates = $4, show_tags = $5, show_technologies = $6, show_links = $7, show_assets = $8, updated_at = NOW()
     WHERE project_id = $9 AND user_id = $10`,
    [s.showDescription, s.showCategory, s.showStatus, s.showDates, s.showTags, s.showTechnologies, s.showLinks, s.showAssets, projectId, input.userId]
  )

  // syncTags deletes every stored row before reinserting, so a caller that
  // omits tags entirely (undefined) would silently wipe them. Only sync when
  // the caller actually supplied a value; an explicit [] still clears them.
  if (input.tags !== undefined) {
    await syncTags(input.userId, projectId, 'tag', input.tags)
  }
  await syncTags(input.userId, projectId, 'technology', input.technologies)
  await syncLinks(projectId, input.links)
  await syncAssets(projectId, input.assets, input.assets.map((a) => a.url))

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
