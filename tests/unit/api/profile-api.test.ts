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

vi.mock('../../../server/utils/auth', () => ({
  requireUser: (event: any) => {
    if (!event?.context?.user) throw Object.assign(new Error('Not authenticated'), { statusCode: 401 })
    return event.context.user
  },
  requireOwnership: vi.fn(async (_event: any, _resource: string, id: unknown) => {
    if (!Number(id)) throw Object.assign(new Error('Valid id is required'), { statusCode: 400 })
    return Number(id)
  }),
}))
// Signed-in user 7, as set by server/middleware/auth.ts
const authed = () => ({ context: { user: { id: 7, is_super_admin: false } } }) as any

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
    await expect(profilePostHandler(authed())).rejects.toEqual(expect.objectContaining({ statusCode: 404 }))
  })

  it('updates profile', async () => {
    vi.mocked(readBody).mockResolvedValue({ userId: 7, name: 'Jane', links: [], documents: [] })
    const res = await profilePostHandler(authed())
    expect(updateProfile).toHaveBeenCalled()
    expect(res).toEqual({ success: true })
  })
})

describe('DELETE /api/profile/assets', () => {
  it('requires id', async () => {
    vi.mocked(getQuery).mockReturnValue({})
    await expect(assetDeleteHandler(authed())).rejects.toEqual(expect.objectContaining({ statusCode: 400 }))
  })
  it('deletes asset', async () => {
    vi.mocked(getQuery).mockReturnValue({ id: '9' })
    await assetDeleteHandler(authed())
    expect(removeProfileAsset).toHaveBeenCalledWith(9)
  })
})

describe('DELETE /api/profile/photo', () => {
  it('returns 404 when profile missing', async () => {
    const { ProfileModel } = await import('../../../server/db/models')
    vi.mocked(ProfileModel.findByUserId).mockResolvedValueOnce(null)
    vi.mocked(getQuery).mockReturnValue({ userId: '7' })
    await expect(photoDeleteHandler(authed())).rejects.toEqual(expect.objectContaining({ statusCode: 404 }))
  })
})

describe('DELETE /api/profile/links', () => {
  it('requires id', async () => {
    vi.mocked(getQuery).mockReturnValue({})
    await expect(linkDeleteHandler(authed())).rejects.toEqual(expect.objectContaining({ statusCode: 400 }))
  })
})
