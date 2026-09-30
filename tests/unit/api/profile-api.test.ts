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

describe('DELETE /api/profile/photo', () => {
  it('returns 404 when profile missing', async () => {
    const { ProfileModel } = await import('../../../server/db/models')
    vi.mocked(ProfileModel.findByUserId).mockResolvedValueOnce(null)
    vi.mocked(getQuery).mockReturnValue({ userId: '7' })
    await expect(photoDeleteHandler({} as any)).rejects.toEqual(expect.objectContaining({ statusCode: 404 }))
  })
})

describe('DELETE /api/profile/links', () => {
  it('requires id', async () => {
    vi.mocked(getQuery).mockReturnValue({})
    await expect(linkDeleteHandler({} as any)).rejects.toEqual(expect.objectContaining({ statusCode: 400 }))
  })
})
