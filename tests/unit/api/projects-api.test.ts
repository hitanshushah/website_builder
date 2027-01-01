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
import updateHandler from '../../../server/api/projects.put'
import statusesHandler from '../../../server/api/statuses.get'
import { createProject, updateProject, getActiveStatuses } from '../../../server/db/projects'

beforeEach(() => vi.clearAllMocks())

describe('POST /api/projects', () => {
  it('returns 400 when name missing', async () => {
    vi.mocked(readBody).mockResolvedValue({ userId: 7, name: '', statusKey: 'planning', tags: [], technologies: [], links: [], assets: [], settings: {} })
    await expect(createHandler({} as any)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('accepts a project without a status', async () => {
    vi.mocked(readBody).mockResolvedValue({ userId: 7, name: 'X', tags: [], technologies: [], links: [], assets: [], settings: {} })
    vi.mocked(createProject).mockResolvedValue({ id: 1, name: 'X' } as any)
    await expect(createHandler({} as any)).resolves.toMatchObject({ success: true })
    expect(vi.mocked(createProject).mock.calls[0][0].statusKey).toBeUndefined()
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

describe('PUT /api/projects', () => {
  it('returns 400 when endDate is before startDate', async () => {
    vi.mocked(getQuery).mockReturnValue({ id: '1' } as any)
    vi.mocked(readBody).mockResolvedValue({
      userId: 7, name: 'X', statusKey: 'planning', startDate: '2025-05-01', endDate: '2025-04-01',
      tags: [], technologies: [], links: [], assets: [], settings: {},
    })
    await expect(updateHandler({} as any)).rejects.toMatchObject({ statusCode: 400 })
    expect(updateProject).not.toHaveBeenCalled()
  })

  it('calls updateProject when endDate is after startDate', async () => {
    vi.mocked(getQuery).mockReturnValue({ id: '1' } as any)
    vi.mocked(readBody).mockResolvedValue({
      userId: 7, name: 'X', statusKey: 'planning', startDate: '2025-05-01', endDate: '2025-06-01',
      tags: [], technologies: [], links: [], assets: [], settings: {},
    })
    vi.mocked(updateProject).mockResolvedValue({ id: 1, name: 'X' } as any)
    const res = await updateHandler({} as any)
    expect(updateProject).toHaveBeenCalled()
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
