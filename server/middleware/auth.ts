import { defineEventHandler, createError, getRequestURL, getMethod, type H3Event } from 'h3'
import { getTrustedIdentity, resolveUser } from '../utils/auth'

// Endpoints reachable without a signed-in user. Everything else under /api needs one.
const PUBLIC_ROUTES = new Set([
  'POST /api/stripe-webhook', // verified by Stripe signature
  'POST /api/send-contact-email', // visitor contact form on public websites
  'GET /api/templates',
  'GET /api/premium-plans',
])

export function isPublicApiRoute(method: string, path: string): boolean {
  if (path.startsWith('/api/_')) return true // framework endpoints, e.g. /api/_nuxt_icon
  return PUBLIC_ROUTES.has(`${method} ${path}`)
}

export async function authenticateApiRequest(event: H3Event): Promise<void> {
  const path = getRequestURL(event).pathname.replace(/\/+$/, '')
  if (!path.startsWith('/api/')) return
  if (isPublicApiRoute(getMethod(event), path)) return

  const identity = getTrustedIdentity(event)
  const user = identity ? await resolveUser(identity) : null
  if (!user) throw createError({ statusCode: 401, statusMessage: 'Not authenticated' })
  if (path.startsWith('/api/admin/') && !user.is_super_admin) {
    throw createError({ statusCode: 404, statusMessage: 'Page Not Found' })
  }
  event.context.user = user
}

export default defineEventHandler(authenticateApiRequest)
