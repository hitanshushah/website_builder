import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createEvent } from 'h3'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'

const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }))
vi.mock('../../../server/db/db', () => ({ query: mockQuery }))

import { getTrustedIdentity, requireUser, requireOwnership, getUserProfileId } from '../../../server/utils/auth'
import { authenticateApiRequest, isPublicApiRoute } from '../../../server/middleware/auth'

const IDENTITY = { 'x-username': 'alice', 'x-authentik-email': 'alice@example.com', 'x-authentik-name': 'Alice' }

// remoteAddress: a real client IP by default; '' mimics Nitro's in-process mock socket.
function makeEvent({ method = 'GET', url = '/api/projects', headers = {} as Record<string, string | undefined>, remoteAddress = '203.0.113.7' } = {}) {
  const socket = new Socket()
  Object.defineProperty(socket, 'remoteAddress', { value: remoteAddress })
  const req = new IncomingMessage(socket)
  req.method = method
  req.url = url
  for (const [k, v] of Object.entries(headers)) if (v !== undefined) req.headers[k] = v
  return createEvent(req, new ServerResponse(req))
}

beforeEach(() => {
  mockQuery.mockReset()
  delete process.env.ADMIN_HOSTS
})
afterEach(() => {
  delete process.env.ADMIN_HOSTS
})

describe('getTrustedIdentity', () => {
  it('trusts identity headers on the admin host', () => {
    const event = makeEvent({ headers: { host: 'admin.webbstyle.com', ...IDENTITY } })
    expect(getTrustedIdentity(event)).toEqual({ username: 'alice', email: 'alice@example.com', name: 'Alice' })
  })

  it('ignores the port when matching the host', () => {
    const event = makeEvent({ headers: { host: 'admin.webbstyle.com:443', ...IDENTITY } })
    expect(getTrustedIdentity(event)?.username).toBe('alice')
  })

  it('rejects spoofed identity headers on public website hosts', () => {
    for (const host of ['alice.webbstyle.com', 'hitanshushah.com', 'localhost']) {
      expect(getTrustedIdentity(makeEvent({ headers: { host, ...IDENTITY } }))).toBeNull()
    }
  })

  it('does not trust X-Forwarded-Host (public Caddy blocks forward the client value)', () => {
    const event = makeEvent({ headers: { host: 'evil.webbstyle.com', 'x-forwarded-host': 'admin.webbstyle.com', ...IDENTITY } })
    expect(getTrustedIdentity(event)).toBeNull()
  })

  it('trusts internal SSR calls (mock socket, Host filled in as localhost)', () => {
    const event = makeEvent({ remoteAddress: '', headers: { host: 'localhost', ...IDENTITY } })
    expect(getTrustedIdentity(event)?.username).toBe('alice')
  })

  it('does not trust an external request just because it has no Host header', () => {
    expect(getTrustedIdentity(makeEvent({ headers: IDENTITY }))).toBeNull()
  })

  it('returns null when username or email is missing', () => {
    expect(getTrustedIdentity(makeEvent({ headers: { host: 'admin.webbstyle.com', 'x-username': 'alice' } }))).toBeNull()
    expect(getTrustedIdentity(makeEvent({ headers: { host: 'admin.webbstyle.com', 'x-authentik-email': 'a@b.c' } }))).toBeNull()
  })

  it('reads trusted hosts from ADMIN_HOSTS', () => {
    process.env.ADMIN_HOSTS = 'localhost, admin.example.test'
    expect(getTrustedIdentity(makeEvent({ headers: { host: 'localhost:3003', ...IDENTITY } }))?.username).toBe('alice')
    expect(getTrustedIdentity(makeEvent({ headers: { host: 'admin.webbstyle.com', ...IDENTITY } }))).toBeNull()
  })
})

describe('authenticateApiRequest', () => {
  const alice = { id: 6, username: 'alice', email: 'alice@example.com', is_super_admin: false }

  it('sets context.user for a trusted request', async () => {
    mockQuery.mockResolvedValueOnce([alice])
    const event = makeEvent({ headers: { host: 'admin.webbstyle.com', ...IDENTITY } })
    await authenticateApiRequest(event)
    expect(event.context.user).toEqual(alice)
    expect(mockQuery.mock.calls[0][1]).toEqual(['alice'])
  })

  it('returns 401 for spoofed headers on a public host', async () => {
    const event = makeEvent({ headers: { host: 'alice.webbstyle.com', ...IDENTITY } })
    await expect(authenticateApiRequest(event)).rejects.toMatchObject({ statusCode: 401 })
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('returns 401 when the Authentik user has no users row', async () => {
    mockQuery.mockResolvedValueOnce([])
    const event = makeEvent({ headers: { host: 'admin.webbstyle.com', ...IDENTITY } })
    await expect(authenticateApiRequest(event)).rejects.toMatchObject({ statusCode: 401 })
  })

  it('hides /api/admin from non super admins', async () => {
    mockQuery.mockResolvedValueOnce([alice])
    const event = makeEvent({ url: '/api/admin/users', headers: { host: 'admin.webbstyle.com', ...IDENTITY } })
    await expect(authenticateApiRequest(event)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('lets super admins into /api/admin', async () => {
    mockQuery.mockResolvedValueOnce([{ ...alice, is_super_admin: true }])
    const event = makeEvent({ url: '/api/admin/users', headers: { host: 'admin.webbstyle.com', ...IDENTITY } })
    await authenticateApiRequest(event)
    expect(event.context.user.is_super_admin).toBe(true)
  })

  it('skips public routes and non-API paths', async () => {
    await authenticateApiRequest(makeEvent({ method: 'POST', url: '/api/stripe-webhook', headers: { host: 'admin.webbstyle.com' } }))
    await authenticateApiRequest(makeEvent({ method: 'POST', url: '/api/send-contact-email', headers: { host: 'alice.webbstyle.com' } }))
    await authenticateApiRequest(makeEvent({ url: '/', headers: { host: 'alice.webbstyle.com' } }))
    await authenticateApiRequest(makeEvent({ url: '/api/_nuxt_icon/lucide.json', headers: { host: 'alice.webbstyle.com' } }))
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('does not treat a GET on a POST-only public route as public', () => {
    expect(isPublicApiRoute('GET', '/api/send-contact-email')).toBe(false)
    expect(isPublicApiRoute('POST', '/api/send-contact-email')).toBe(true)
  })

  it('ignores a trailing slash when matching routes', async () => {
    const event = makeEvent({ url: '/api/projects/', headers: { host: 'alice.webbstyle.com', ...IDENTITY } })
    await expect(authenticateApiRequest(event)).rejects.toMatchObject({ statusCode: 401 })
  })
})

describe('requireUser', () => {
  it('returns the authenticated user', () => {
    const event = makeEvent()
    event.context.user = { id: 1 }
    expect(requireUser(event)).toEqual({ id: 1 })
  })

  it('throws 401 without one', () => {
    expect(() => requireUser(makeEvent())).toThrow(expect.objectContaining({ statusCode: 401 }))
  })
})

describe('requireOwnership', () => {
  const withUser = () => {
    const event = makeEvent()
    event.context.user = { id: 6 }
    return event
  }

  it('passes when the row belongs to the user', async () => {
    mockQuery.mockResolvedValueOnce([{ '?column?': 1 }])
    await expect(requireOwnership(withUser(), 'achievements', '12')).resolves.toBe(12)
    expect(mockQuery.mock.calls[0][0]).toContain('p.user_id = $2')
    expect(mockQuery.mock.calls[0][1]).toEqual([12, 6])
  })

  it('returns 404 for another user\'s row', async () => {
    mockQuery.mockResolvedValueOnce([])
    await expect(requireOwnership(withUser(), 'projects', 99)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('returns 400 for a missing or invalid id', async () => {
    for (const bad of [undefined, '', 'abc', 0, -1, 1.5]) {
      await expect(requireOwnership(withUser(), 'skills', bad)).rejects.toMatchObject({ statusCode: 400 })
    }
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('returns 401 when not signed in', async () => {
    await expect(requireOwnership(makeEvent(), 'skills', 1)).rejects.toMatchObject({ statusCode: 401 })
  })
})

describe('getUserProfileId', () => {
  it('returns the profile id', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 3 }])
    await expect(getUserProfileId(6)).resolves.toBe(3)
  })

  it('404s when the user has no profile', async () => {
    mockQuery.mockResolvedValueOnce([])
    await expect(getUserProfileId(6)).rejects.toMatchObject({ statusCode: 404 })
  })
})
