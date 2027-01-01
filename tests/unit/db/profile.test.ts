import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ProfileUpdateInput, ProjectAssetInput } from '../../../app/types'

const { mockQuery, mockDeleteFile } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
  mockDeleteFile: vi.fn(),
}))

vi.mock('../../../server/db/db', () => ({ query: mockQuery }))
vi.mock('../../../server/minio/client', () => ({
  deleteFile: mockDeleteFile,
  minioConfig: { publicUrl: 'http://minio:4810', bucket: 'projectsdashboard' },
}))

import {
  updateProfile,
  syncProfileLinks,
  removeProfilePhoto,
  removeProfileAsset,
  removeProfileLink,
  getProfileRow,
} from '../../../server/db/profile'

const PHOTO = 'http://minio:4810/projectsdashboard/u/profile/1_p.png'
const DOC = (name: string) => `http://minio:4810/projectsdashboard/u/documents/${name}`

const doc = (url: string, overrides: Partial<ProjectAssetInput> = {}): ProjectAssetInput => ({
  url,
  display_name: url.split('/').pop() || url,
  size: 1,
  mime_type: 'application/pdf',
  type: 'documents',
  ...overrides,
})

const baseInput = (overrides: Partial<ProfileUpdateInput> = {}): ProfileUpdateInput => ({
  profileId: 1,
  name: 'Jane',
  designation: 'Dev',
  links: [],
  documents: [],
  ...overrides,
})

beforeEach(() => {
  mockQuery.mockReset()
  mockDeleteFile.mockReset()
  mockDeleteFile.mockResolvedValue(undefined)
})

const sqls = () => mockQuery.mock.calls.map((c) => String(c[0]))

describe('updateProfile', () => {
  it('updates editable fields and nulls missing ones', async () => {
    mockQuery.mockResolvedValue([])
    await updateProfile(baseInput({ name: 'Jane', designation: 'Dev' }))

    expect(mockQuery.mock.calls.length).toBe(3) // UPDATE, links delete, documents select
    const updateCall = mockQuery.mock.calls[0]
    expect(String(updateCall[0])).toMatch(/UPDATE profiles/)
    expect(String(updateCall[0])).toMatch(/designation/)
    expect(String(updateCall[0])).toMatch(/updated_at = NOW\(\)/)
    expect(updateCall[1]).toEqual(['Jane', 'Dev', null, null, null, null, null, 1])
    expect(sqls()[1]).toMatch(/DELETE FROM links/)
    expect(sqls()[2]).toMatch(/SELECT id, filename FROM assets/)
    expect(sqls()[2]).toContain(`display_name <> 'Profile Photo'`)
  })

  it('nulls missing name/designation and keeps provided bio/city', async () => {
    mockQuery.mockResolvedValue([])
    await updateProfile(baseInput({ name: undefined, designation: undefined, bio: 'Bio', city: 'City' }))
    expect(mockQuery.mock.calls[0][1]).toEqual([null, null, 'Bio', null, 'City', null, null, 1])
  })

  it('writes street alongside the other location fields', async () => {
    mockQuery.mockResolvedValue([])
    await updateProfile(baseInput({ street: '12 Main St', city: 'City', province: 'Prov', country: 'CA' }))

    const updateCall = mockQuery.mock.calls[0]
    expect(String(updateCall[0])).toMatch(/street = \$4/)
    // [name, designation, bio, street, city, province, country, profileId]
    expect(updateCall[1]).toEqual(['Jane', 'Dev', null, '12 Main St', 'City', 'Prov', 'CA', 1])
  })

  it('replaces the previous Profile Photo asset and inserts the new one', async () => {
    mockQuery
      .mockResolvedValueOnce([]) // 1. profiles UPDATE
      .mockResolvedValueOnce([{ id: 41, filename: PHOTO }]) // 2. previous photo select
      .mockResolvedValueOnce([]) // 3. DELETE asset 41
      .mockResolvedValueOnce([{ id: 5 }]) // 4. asset_types images select
      .mockResolvedValueOnce([]) // 5. INSERT photo asset
      .mockResolvedValueOnce([]) // 6. links delete
      .mockResolvedValueOnce([]) // 7. documents select

    const newPhoto = 'http://minio:4810/projectsdashboard/u/profile/2_p.png'
    await updateProfile(baseInput({ photoUrl: newPhoto }))

    expect(mockQuery.mock.calls.length).toBe(7)
    expect(mockDeleteFile).toHaveBeenCalledTimes(1)
    expect(mockDeleteFile.mock.calls[0]).toEqual(['projectsdashboard', 'u/profile/1_p.png'])

    const photoInsert = mockQuery.mock.calls[4]
    expect(String(photoInsert[0])).toMatch(/INSERT INTO assets/)
    expect(String(photoInsert[0])).toContain('is_active')
    expect(String(photoInsert[0])).not.toMatch(/size|mime_type|position/)
    expect(photoInsert[1]).toEqual([1, newPhoto, 5])
  })

  it('keeps the photo untouched when the submitted URL is the current one (regression: save deleted the photo file)', async () => {
    mockQuery
      .mockResolvedValueOnce([]) // profiles UPDATE
      .mockResolvedValueOnce([{ id: 41, filename: PHOTO }]) // current photo select
      .mockResolvedValue([]) // links delete, documents select

    await updateProfile(baseInput({ photoUrl: PHOTO }))

    expect(mockDeleteFile).not.toHaveBeenCalled()
    expect(sqls().some((q) => /DELETE FROM assets/.test(q))).toBe(false)
    expect(sqls().some((q) => /INSERT INTO assets/.test(q))).toBe(false)
  })

  it('creates the images asset type if missing when replacing a photo', async () => {
    mockQuery
      .mockResolvedValueOnce([]) // UPDATE
      .mockResolvedValueOnce([]) // previous photo select (none)
      .mockResolvedValueOnce([]) // asset_types select (missing)
      .mockResolvedValueOnce([{ id: 7 }]) // INSERT asset_types
      .mockResolvedValueOnce([]) // INSERT photo asset
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // documents select

    await updateProfile(baseInput({ photoUrl: PHOTO }))

    expect(mockDeleteFile).not.toHaveBeenCalled()
    expect(sqls()[2]).toMatch(/SELECT id FROM asset_types/)
    expect(sqls()[3]).toMatch(/INSERT INTO asset_types/)
    expect(mockQuery.mock.calls[3][1]).toEqual(['images', 'images'])
    expect(sqls()[4]).toMatch(/INSERT INTO assets/)
  })

  it('diff-syncs documents: deletes removed, keeps submitted, inserts new ones once', async () => {
    const keep = DOC('keep.pdf')
    const old = DOC('old.pdf')
    const fresh = DOC('new.pdf')

    mockQuery
      .mockResolvedValueOnce([]) // UPDATE
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([
        { id: 11, filename: keep },
        { id: 12, filename: old },
      ]) // documents current select
      .mockResolvedValueOnce([]) // DELETE asset 12
      .mockResolvedValueOnce([{ id: 6 }]) // asset_types documents select
      .mockResolvedValueOnce([]) // INSERT new asset

    await updateProfile(baseInput({ documents: [doc(keep), doc(fresh, { display_name: 'New CV' })] }))

    expect(mockDeleteFile).toHaveBeenCalledTimes(1)
    expect(mockDeleteFile.mock.calls[0]).toEqual(['projectsdashboard', 'u/documents/old.pdf'])

    const assetDeletes = mockQuery.mock.calls.filter((c) => String(c[0]).includes('DELETE FROM assets'))
    expect(assetDeletes).toHaveLength(1)
    expect(assetDeletes[0][1]).toEqual([12])

    const assetInserts = mockQuery.mock.calls.filter((c) => String(c[0]).includes('INSERT INTO assets'))
    expect(assetInserts).toHaveLength(1) // keep.pdf is NOT re-inserted
    expect(assetInserts[0][1]).toEqual([1, 'New CV', fresh, 6])
  })

  it('uses the submitted asset type key, falling back to documents', async () => {
    mockQuery
      .mockResolvedValueOnce([]) // UPDATE
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // documents select
      .mockResolvedValueOnce([{ id: 8 }]) // asset_types 'others' select
      .mockResolvedValueOnce([]) // INSERT doc 1
      .mockResolvedValueOnce([{ id: 6 }]) // asset_types 'documents' select
      .mockResolvedValueOnce([]) // INSERT doc 2

    await updateProfile(
      baseInput({
        documents: [
          doc(DOC('x.zip'), { mime_type: 'application/zip', type: 'others' }),
          doc(DOC('y.pdf'), { type: '' }),
        ],
      })
    )

    const typeSelects = mockQuery.mock.calls
      .filter((c) => String(c[0]).includes('SELECT id FROM asset_types'))
      .map((c) => c[1])
    expect(typeSelects).toEqual([['others'], ['documents']])
  })

  it('still deletes the DB row when MinIO delete fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockDeleteFile.mockRejectedValueOnce(new Error('boom'))
    mockQuery
      .mockResolvedValueOnce([]) // UPDATE
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([{ id: 12, filename: DOC('old.pdf') }]) // documents select
      .mockResolvedValueOnce([]) // DELETE asset row

    await expect(updateProfile(baseInput({ documents: [] }))).resolves.toBeUndefined()

    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(sqls().some((q) => q.includes('DELETE FROM assets'))).toBe(true)
    errorSpy.mockRestore()
  })
})

describe('syncProfileLinks', () => {
  it('deletes all then inserts with link type heuristics', async () => {
    mockQuery
      .mockResolvedValueOnce([]) // delete
      .mockResolvedValueOnce([{ id: 1 }]) // link type github
      .mockResolvedValueOnce([]) // insert
      .mockResolvedValueOnce([{ id: 2 }]) // link type portfolio
      .mockResolvedValueOnce([]) // insert

    await syncProfileLinks(5, [
      { title: 'Github', url: 'https://github.com/x' },
      { title: 'Website', url: 'https://x.dev' },
    ])

    const typeQueries = mockQuery.mock.calls.filter((c) => String(c[0]).includes('FROM link_types'))
    expect(typeQueries.map((c) => c[1])).toEqual([['github'], ['portfolio']])

    const deletes = mockQuery.mock.calls.filter((c) => String(c[0]).includes('DELETE FROM links'))
    expect(deletes[0][1]).toEqual([5])
    expect(String(deletes[0][0])).toContain(`linkable_type = 'App\\Models\\Profile'`)

    // links table has a key column and NO position column in the shared schema
    const inserts = mockQuery.mock.calls.filter((c) => String(c[0]).includes('INSERT INTO links'))
    expect(inserts[0][1]).toEqual(['github', 5, 'Github', 'https://github.com/x', 1])
    expect(inserts[1][1]).toEqual(['portfolio', 5, 'Website', 'https://x.dev', 2])
    expect(String(inserts[0][0])).toContain('key,')
    expect(String(inserts[0][0])).not.toContain('position')
  })

  it('creates a missing link type instead of reusing', async () => {
    mockQuery
      .mockResolvedValueOnce([]) // delete
      .mockResolvedValueOnce([]) // link_types select (missing)
      .mockResolvedValueOnce([{ id: 9 }]) // INSERT link_types
      .mockResolvedValueOnce([]) // INSERT link

    await syncProfileLinks(5, [{ title: 'Personal Blog', url: 'https://blog.example.com' }])

    expect(mockQuery.mock.calls[1][1]).toEqual(['portfolio'])
    expect(sqls()[2]).toMatch(/INSERT INTO link_types/)
    expect(mockQuery.mock.calls[2][1]).toEqual(['portfolio', 'portfolio'])
  })

  it('maps every title heuristic: github, linkedin, demo/live/project, portfolio', async () => {
    const links = [
      { title: 'Github Profile', url: 'u1' },
      { title: 'LinkedIn Profile', url: 'u2' },
      { title: 'Demo App', url: 'u3' },
      { title: 'Live Site', url: 'u4' },
      { title: 'Project X', url: 'u5' },
      { title: 'Website', url: 'u6' },
    ]
    mockQuery.mockResolvedValueOnce([]) // delete
    for (let i = 0; i < links.length; i++) {
      mockQuery.mockResolvedValueOnce([{ id: i + 1 }]) // link_types select
      mockQuery.mockResolvedValueOnce([]) // link insert
    }

    await syncProfileLinks(5, links)

    const typeKeys = mockQuery.mock.calls
      .filter((c) => String(c[0]).includes('SELECT id FROM link_types'))
      .map((c) => c[1][0])
    expect(typeKeys).toEqual(['github', 'linkedin', 'liveurl', 'liveurl', 'liveurl', 'portfolio'])
  })

  it('only deletes when the links list is empty', async () => {
    mockQuery.mockResolvedValue([])
    await syncProfileLinks(5, [])
    expect(mockQuery.mock.calls.length).toBe(1)
    expect(sqls()[0]).toMatch(/DELETE FROM links/)
    expect(sqls().some((q) => q.includes('INSERT INTO links'))).toBe(false)
  })
})

describe('removeProfilePhoto', () => {
  it('deletes Profile Photo asset and its MinIO object', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 3, filename: PHOTO }])
      .mockResolvedValueOnce([]) // DELETE asset row

    await removeProfilePhoto(5)

    expect(sqls()[0]).toMatch(/SELECT id, filename FROM assets/)
    expect(sqls()[0]).toContain(`display_name = 'Profile Photo'`)
    expect(mockQuery.mock.calls[0][1]).toEqual([5])
    expect(sqls()[1]).toMatch(/DELETE FROM assets/)
    expect(mockQuery.mock.calls[1][1]).toEqual([3])
    expect(mockDeleteFile).toHaveBeenCalledTimes(1)
    expect(mockDeleteFile.mock.calls[0]).toEqual(['projectsdashboard', 'u/profile/1_p.png'])
  })

  it('removes every photo row found', async () => {
    mockQuery
      .mockResolvedValueOnce([
        { id: 3, filename: PHOTO },
        { id: 4, filename: 'http://minio:4810/projectsdashboard/u/profile/2_p.png' },
      ])
      .mockResolvedValue([]) // DELETE rows

    await removeProfilePhoto(5)

    expect(mockDeleteFile).toHaveBeenCalledTimes(2)
    expect(mockQuery.mock.calls.filter((c) => String(c[0]).includes('DELETE FROM assets'))).toHaveLength(2)
  })

  it('does nothing when there is no photo row', async () => {
    mockQuery.mockResolvedValueOnce([])
    await removeProfilePhoto(5)
    expect(mockQuery.mock.calls.length).toBe(1)
    expect(mockDeleteFile).not.toHaveBeenCalled()
  })
})

describe('removeProfileAsset', () => {
  it('deletes the asset by id and its MinIO object', async () => {
    const externalUrl = 'https://other.example.com/u/documents/1_cv.pdf'
    mockQuery
      .mockResolvedValueOnce([{ id: 9, filename: externalUrl }])
      .mockResolvedValueOnce([]) // DELETE asset row

    await removeProfileAsset(9)

    expect(sqls()[0]).toMatch(/SELECT .* FROM assets/)
    expect(sqls()[0]).toContain(`assetable_type = 'App\\Models\\Profile'`)
    expect(sqls()[0]).toContain('deleted_at IS NULL')
    expect(mockQuery.mock.calls[0][1]).toEqual([9])
    // non-MinIO URLs are passed through unchanged as the object key
    expect(mockDeleteFile.mock.calls[0]).toEqual(['projectsdashboard', externalUrl])
    expect(sqls()[1]).toMatch(/DELETE FROM assets/)
    expect(mockQuery.mock.calls[1][1]).toEqual([9])
  })

  it('does nothing when the asset is not a profile asset', async () => {
    mockQuery.mockResolvedValueOnce([])
    await removeProfileAsset(9)
    expect(mockQuery.mock.calls.length).toBe(1)
    expect(mockDeleteFile).not.toHaveBeenCalled()
  })
})

describe('removeProfileLink', () => {
  it('deletes the link by id, scoped to profiles', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 9 }])
    await removeProfileLink(9)
    expect(sqls()[0]).toMatch(/DELETE FROM links/)
    expect(sqls()[0]).toContain(`linkable_type = 'App\\Models\\Profile'`)
    expect(mockQuery.mock.calls[0][1]).toEqual([9])
  })
})

describe('getProfileRow', () => {
  it('returns the profile row in the user_profile CTE shape', async () => {
    const row = {
      user_id: 3,
      username: 'jane',
      email: 'j@x.com',
      profile_id: 1,
      name: 'Jane',
      links: [],
      documents: [],
    }
    mockQuery.mockResolvedValueOnce([row])

    await expect(getProfileRow(1)).resolves.toEqual(row)

    const sql = sqls()[0]
    expect(sql).toMatch(/WITH user_profile/)
    expect(sql).toContain('profile_photo_url')
    expect(sql).toContain('projects_board_url')
    // street must be read back, or every profile save blanks the stored value
    expect(sql).toContain('p.street')
    expect(sql).toContain('p.city')
    expect(sql).toContain(`display_name = 'Profile Photo'`)
    expect(sql).toContain(`at.key = 'documents'`)
    expect(sql).toContain(`'name', a.display_name`)
    expect(sql).toContain('WHERE p.id = $1')
    expect(sql).not.toMatch(/WHERE u\.id/)
    expect(mockQuery.mock.calls[0][1]).toEqual([1])
  })

  it('throws when the profile row is missing', async () => {
    mockQuery.mockResolvedValueOnce([])
    await expect(getProfileRow(1)).rejects.toThrow('Profile not found')
  })
})
