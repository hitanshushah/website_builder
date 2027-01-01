import { query } from './db'
import { deleteFile, minioConfig } from '../minio/client'
import type { ProfileUpdateInput, ProjectLinkInput, UserProfile } from '../../app/types'

// ---------- helpers ----------

// Same heuristic as the board's ProfileController::determineLinkType, extended
// with the shared liveurl rule used for project links (see projects.ts).
function determineLinkType(title: string): string {
  const t = title.toLowerCase()
  if (t.includes('github')) return 'github'
  if (t.includes('linkedin')) return 'linkedin'
  if (t.includes('demo') || t.includes('live') || t.includes('project')) return 'liveurl'
  return 'portfolio'
}

// link_types / asset_types have NO timestamps in the shared schema.
async function getOrCreateLinkTypeId(key: string): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM link_types WHERE key = $1`, [key])
  if (found.length > 0) return found[0]!.id
  const inserted = await query<{ id: number }>(`INSERT INTO link_types (name, key) VALUES ($1, $2) RETURNING id`, [key, key])
  return inserted[0]!.id
}

async function getAssetTypeId(key: string): Promise<number> {
  const found = await query<{ id: number }>(`SELECT id FROM asset_types WHERE key = $1`, [key])
  if (found.length > 0) return found[0]!.id
  const inserted = await query<{ id: number }>(`INSERT INTO asset_types (name, key) VALUES ($1, $2) RETURNING id`, [key, key])
  return inserted[0]!.id
}

function objectKeyFromUrl(url: string): string {
  const prefix = `${minioConfig.publicUrl}/${minioConfig.bucket}/`
  return url.startsWith(prefix) ? url.slice(prefix.length) : url
}

// Hard-deletes an asset row and removes its MinIO object (best effort —
// MinIO errors are logged, not thrown, so the DB row is always cleaned up).
async function deleteAssetRow(row: { id: number; filename: string }): Promise<void> {
  await deleteFile(minioConfig.bucket, objectKeyFromUrl(row.filename)).catch((e: unknown) => console.error('MinIO delete failed', e))
  await query(`DELETE FROM assets WHERE id = $1`, [row.id])
}

// ---------- public functions ----------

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

  // Profile photo: replace the previous 'Profile Photo' asset only when the URL changed.
  // The form always resends the current URL; deleting it would remove the live file.
  const previous = input.photoUrl
    ? await query<{ id: number; filename: string }>(
        `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Profile' AND display_name = 'Profile Photo' AND deleted_at IS NULL`,
        [input.profileId]
      )
    : []
  if (input.photoUrl && !previous.some((row) => row.filename === input.photoUrl)) {
    for (const row of previous) await deleteAssetRow(row)

    const imageTypeId = await getAssetTypeId('images')
    await query(
      `INSERT INTO assets (assetable_id, assetable_type, display_name, filename, asset_type_id, is_active, created_at, updated_at)
       VALUES ($1, 'App\\Models\\Profile', 'Profile Photo', $2, $3, true, NOW(), NOW())`,
      [input.profileId, input.photoUrl, imageTypeId]
    )
  }

  await syncProfileLinks(input.profileId, input.links)

  // Documents: delete document assets no longer in the submitted list, keep the
  // ones still submitted, and insert only the new ones (no duplicate rows).
  const current = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Profile' AND display_name <> 'Profile Photo' AND deleted_at IS NULL`,
    [input.profileId]
  )
  const keptFilenames = new Set<string>()
  const submittedUrls = new Set(input.documents.map((d) => d.url))
  for (const row of current) {
    if (submittedUrls.has(row.filename)) keptFilenames.add(row.filename)
    else await deleteAssetRow(row)
  }
  for (const doc of input.documents) {
    if (keptFilenames.has(doc.url)) continue // already stored — keep the existing row
    const typeId = await getAssetTypeId(doc.type || 'documents')
    await query(
      `INSERT INTO assets (assetable_id, assetable_type, display_name, filename, asset_type_id, is_active, created_at, updated_at)
       VALUES ($1, 'App\\Models\\Profile', $2, $3, $4, true, NOW(), NOW())`,
      [input.profileId, doc.display_name, doc.url, typeId]
    )
  }
}

export async function syncProfileLinks(profileId: number, links: ProjectLinkInput[]): Promise<void> {
  await query(`DELETE FROM links WHERE linkable_id = $1 AND linkable_type = 'App\\Models\\Profile'`, [profileId])
  for (const link of links) {
    const typeKey = determineLinkType(link.title)
    const typeId = await getOrCreateLinkTypeId(typeKey)
    await query(
      `INSERT INTO links (key, linkable_id, linkable_type, name, url, link_type_id, created_at, updated_at)
       VALUES ($1, $2, 'App\\Models\\Profile', $3, $4, $5, NOW(), NOW())`,
      [typeKey, profileId, link.title, link.url, typeId]
    )
  }
}

export async function removeProfilePhoto(profileId: number): Promise<void> {
  const rows = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE assetable_id = $1 AND assetable_type = 'App\\Models\\Profile' AND display_name = 'Profile Photo' AND deleted_at IS NULL`,
    [profileId]
  )
  for (const row of rows) await deleteAssetRow(row)
}

export async function removeProfileAsset(assetId: number): Promise<void> {
  const rows = await query<{ id: number; filename: string }>(
    `SELECT id, filename FROM assets WHERE id = $1 AND assetable_type = 'App\\Models\\Profile' AND deleted_at IS NULL`,
    [assetId]
  )
  for (const row of rows) await deleteAssetRow(row)
}

export async function removeProfileLink(linkId: number): Promise<void> {
  await query(`DELETE FROM links WHERE id = $1 AND linkable_type = 'App\\Models\\Profile'`, [linkId])
}

export async function getProfileRow(profileId: number): Promise<UserProfile> {
  // Same user_profile CTE as getProjectsBoardData, verbatim, so the refreshed
  // row has exactly the shape the frontend already consumes. The only deviation
  // is the WHERE key: p.id (profile id) instead of u.id (user id).
  const rows = await query<UserProfile>(
    `WITH user_profile AS (
        SELECT
            u.id AS user_id,
            u.username,
            u.email,
            p.id AS profile_id,
            p.name,
            p.designation,
            p.bio,
            p.street,
            p.city,
            p.province,
            p.country,
            p.phone_number,
            p.secondary_email,
            p.introduction,
            p.hide_phone_on_website,
            p.hide_secondary_email_on_website,
            p.hide_introduction_on_website,
            p.override_email,
            p.public_url,
            p.share_profile,
            p.website_url,
            p.personal_website_url,
            p.share_website,
            p.share_personal_website,
            -- Projects Board URL (only if share_profile is true)
            CASE
                WHEN p.share_profile = TRUE AND p.public_url IS NOT NULL THEN p.public_url
                ELSE NULL
            END AS projects_board_url,
            -- Profile Photo
            (
                SELECT a.filename
                FROM assets a
                JOIN asset_types at ON a.asset_type_id = at.id
                WHERE a.assetable_id = p.id
                  AND a.assetable_type = 'App\\Models\\Profile'
                  AND a.display_name = 'Profile Photo'
                  AND at.key = 'images'
                  AND a.deleted_at IS NULL
                LIMIT 1
            ) AS profile_photo_url,
            -- Profile Links
            (
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'title', l.name,
                        'url', l.url,
                        'type', lt.key
                    )
                ), '[]'::jsonb)
                FROM links l
                JOIN link_types lt ON l.link_type_id = lt.id
                WHERE l.linkable_id = p.id
                  AND l.linkable_type = 'App\\Models\\Profile'
                  AND l.deleted_at IS NULL
            ) AS links,
            -- Profile Documents
            (
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        'id', a.id,
                        'name', a.display_name,
                        'display_name', a.display_name,
                        'filename', a.filename,
                        'url', a.filename,
                        'type', at.key
                    )
                ), '[]'::jsonb)
                FROM assets a
                JOIN asset_types at ON a.asset_type_id = at.id
                WHERE a.assetable_id = p.id
                  AND a.assetable_type = 'App\\Models\\Profile'
                  AND a.display_name <> 'Profile Photo'
                  AND at.key = 'documents'
                  AND a.deleted_at IS NULL
            ) AS documents
        FROM users u
        LEFT JOIN profiles p ON p.user_id = u.id
        WHERE p.id = $1
    )

    SELECT * FROM user_profile`,
    [profileId]
  )
  if (rows.length === 0) throw new Error('Profile not found')
  return rows[0]!
}
