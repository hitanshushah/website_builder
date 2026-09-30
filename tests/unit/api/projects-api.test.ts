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
