import { createError, getRequestHeader, type H3Event } from 'h3'
import { query } from '../db/db'

export interface Identity {
  username: string
  email: string
  name?: string
}

export interface AuthUser {
  id: number
  username: string
  email: string
  is_super_admin: boolean
}

// Hosts that sit behind Authentik (Caddy `import auth`). Only there are the
// identity headers set by the proxy; on public hosts (*.webbstyle.com, custom
// domains) Caddy passes client headers through, so they are attacker-controlled.
export function trustedHosts(): string[] {
  const configured = (process.env.ADMIN_HOSTS || 'admin.webbstyle.com')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
  return configured
}

function hostOf(event: H3Event): string {
  // Deliberately ignore X-Forwarded-Host: the public Caddy blocks forward the client's value.
  return (getRequestHeader(event, 'host') || '').split(':')[0]!.toLowerCase()
}

// Nitro's in-process calls (useFetch/useRequestFetch during SSR) run on
// node-mock-http's mock socket, whose remoteAddress is "" — a real TCP peer always
// has an address. Their Host is filled in as "localhost", so Host can't identify
// them. Identity headers on such calls were forwarded from the outer request,
// which already passed this check.
function isInternalCall(event: H3Event): boolean {
  return (event.node.req.socket as { remoteAddress?: string } | undefined)?.remoteAddress === ''
}

// Identity from Authentik headers, or null when the request cannot be trusted.
export function getTrustedIdentity(event: H3Event): Identity | null {
  if (!isInternalCall(event) && !trustedHosts().includes(hostOf(event))) return null

  const username = getRequestHeader(event, 'x-username')
  const email = getRequestHeader(event, 'x-authentik-email')
  if (!username || !email) return null
  return { username, email, name: getRequestHeader(event, 'x-authentik-name') || undefined }
}

export async function resolveUser(identity: Identity): Promise<AuthUser | null> {
  const rows = await query<AuthUser>(
    'SELECT id, username, email, COALESCE(is_super_admin, false) AS is_super_admin FROM users WHERE username = $1',
    [identity.username]
  )
  return rows[0] ?? null
}

// The signed-in user for an API request (set by server/middleware/auth.ts).
export function requireUser(event: H3Event): AuthUser {
  const user = event.context.user as AuthUser | undefined
  if (!user) throw createError({ statusCode: 401, statusMessage: 'Not authenticated' })
  return user
}

// Ownership lookups: each returns a row only when <id> belongs to user <$2>.
const OWNERSHIP: Record<string, string> = {
  achievements: `SELECT 1 FROM achievements t JOIN profiles p ON p.id = t.profile_id WHERE t.id = $1 AND p.user_id = $2`,
  certifications: `SELECT 1 FROM certifications t JOIN profiles p ON p.id = t.profile_id WHERE t.id = $1 AND p.user_id = $2`,
  courses: `SELECT 1 FROM courses t JOIN profiles p ON p.id = t.profile_id WHERE t.id = $1 AND p.user_id = $2`,
  education: `SELECT 1 FROM education t JOIN profiles p ON p.id = t.profile_id WHERE t.id = $1 AND p.user_id = $2`,
  experiences: `SELECT 1 FROM experiences t JOIN profiles p ON p.id = t.profile_id WHERE t.id = $1 AND p.user_id = $2`,
  publications: `SELECT 1 FROM publications t JOIN profiles p ON p.id = t.profile_id WHERE t.id = $1 AND p.user_id = $2`,
  skills: `SELECT 1 FROM skills t JOIN profiles p ON p.id = t.profile_id WHERE t.id = $1 AND p.user_id = $2`,
  skill_categories: `SELECT 1 FROM skill_categories WHERE id = $1 AND user_id = $2`,
  colors: `SELECT 1 FROM colors WHERE id = $1 AND user_id = $2`,
  projects: `SELECT 1 FROM projects WHERE id = $1 AND user_id = $2`,
  profiles: `SELECT 1 FROM profiles WHERE id = $1 AND user_id = $2`,
  profile_assets: `SELECT 1 FROM assets a JOIN profiles p ON p.id = a.assetable_id WHERE a.id = $1 AND a.assetable_type = 'App\\Models\\Profile' AND p.user_id = $2`,
  profile_links: `SELECT 1 FROM links l JOIN profiles p ON p.id = l.linkable_id WHERE l.id = $1 AND l.linkable_type = 'App\\Models\\Profile' AND p.user_id = $2`,
}

export type OwnedResource = keyof typeof OWNERSHIP

// 404 (not 403) so ids of other users' rows are not confirmed to exist.
export async function requireOwnership(event: H3Event, resource: OwnedResource, id: unknown): Promise<number> {
  const user = requireUser(event)
  const numericId = Number(id)
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Valid id is required' })
  }
  const sql = OWNERSHIP[resource]
  if (!sql) throw new Error(`Unknown resource ${resource}`)
  const rows = await query(sql, [numericId, user.id])
  if (rows.length === 0) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return numericId
}

export async function getUserProfileId(userId: number): Promise<number> {
  const rows = await query<{ id: number }>('SELECT id FROM profiles WHERE user_id = $1', [userId])
  if (rows.length === 0) throw createError({ statusCode: 404, statusMessage: 'Profile not found' })
  return rows[0]!.id
}
