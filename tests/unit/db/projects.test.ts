import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ProjectInput } from '../../../app/types'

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
  slugify,
  toggleHideOnWebsite,
  getActiveStatuses,
  getAllProjects,
  createProject,
  updateProject,
  deleteProject,
  updateSortingOrders,
} from '../../../server/db/projects'

const baseSettings = () => ({
  showDescription: true,
  showCategory: true,
  showStatus: true,
  showDates: true,
  showTags: true,
  showTechnologies: true,
  showLinks: true,
  showAssets: true,
})

const baseInput = (overrides: Partial<ProjectInput> = {}): ProjectInput => ({
  userId: 7,
  name: 'My Project',
  description: 'desc',
  categoryName: 'Web',
  startDate: '2025-01-01',
  endDate: '2025-02-01',
  statusKey: 'planning',
  tags: ['api'],
  technologies: ['vue'],
  links: [{ title: 'Github', url: 'https://github.com/a/b' }],
  assets: [],
  settings: baseSettings(),
  ...overrides,
})

beforeEach(() => {
  mockQuery.mockReset()
  mockDeleteFile.mockReset()
  mockDeleteFile.mockResolvedValue(undefined)
})

const sqls = () => mockQuery.mock.calls.map((c) => c[0] as string)

describe('slugify', () => {
  // Must byte-match the Laravel board's strtolower(str_replace(' ', '_', $name))
  // so board-created category rows are reused instead of duplicated.
  it('lowercases and replaces spaces with underscores', () => {
    expect(slugify('My Project')).toBe('my_project')
    expect(slugify('Web Dev')).toBe('web_dev')
  })

  it('lowercases uppercase input', () => {
    expect(slugify('WEB DEV')).toBe('web_dev')
    expect(slugify('My Project')).toBe(slugify('MY PROJECT'))
  })

  it('replaces only spaces — existing dashes and punctuation are preserved', () => {
    expect(slugify('Front-End')).toBe('front-end')
    expect(slugify('a  b')).toBe('a__b')
    expect(slugify('C++ & Me')).toBe('c++_&_me')
    expect(slugify('Single')).toBe('single')
  })
})

describe('toggleHideOnWebsite', () => {
  it('toggles and returns the project row', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 5, name: 'A' }])
    const result = await toggleHideOnWebsite(5)
    expect(result).toEqual({ id: 5, name: 'A' })
    expect(mockQuery.mock.calls[0][0]).toMatch(/UPDATE projects/)
    expect(mockQuery.mock.calls[0][0]).toMatch(/hide_on_website/)
    expect(mockQuery.mock.calls[0][1]).toEqual([5])
  })

  it('throws when project is missing', async () => {
    mockQuery.mockResolvedValueOnce([])
    await expect(toggleHideOnWebsite(5)).rejects.toThrow('Project not found or already deleted')
  })
})

describe('getActiveStatuses', () => {
  it('returns active statuses', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 1, name: 'Planning', key: 'planning' }])
    const result = await getActiveStatuses()
    expect(result).toEqual([{ id: 1, name: 'Planning', key: 'planning' }])
    expect(mockQuery.mock.calls[0][0]).toContain('FROM status')
    expect(mockQuery.mock.calls[0][0]).toContain('is_active = true')
  })
})

describe('getAllProjects', () => {
  it('returns projects WITHOUT visibility filters, ordered by sorting_order', async () => {
    mockQuery.mockResolvedValueOnce([
      { project: { id: 1, name: 'A', hide_on_website: true } },
      { project: { id: 2, name: 'B' } },
    ])
    const result = await getAllProjects(7)
    expect(result).toEqual([
      { id: 1, name: 'A', hide_on_website: true },
      { id: 2, name: 'B' },
    ])
    const sql = mockQuery.mock.calls[0][0] as string
    expect(sql).not.toMatch(/hide_on_website\s*=\s*FALSE/)
    expect(sql).not.toMatch(/is_public\s*=\s*TRUE/)
    expect(sql).toMatch(/ORDER BY pr\.sorting_order ASC/)
    expect(sql).toMatch(/pr\.created_at DESC/)
    expect(mockQuery.mock.calls[0][1]).toEqual([7])
  })

  // The edit form PUTs back what the read path returns. Without a tags
  // projection the UI can only send an empty array, which wipes stored rows.
  it('selects tags alongside technologies so the dashboard can round-trip them', async () => {
    mockQuery.mockResolvedValueOnce([])
    await getAllProjects(7)

    const sql = mockQuery.mock.calls[0][0] as string
    expect(sql).toContain(`'technologies',`)
    expect(sql).toContain(`'tags',`)
    expect(sql).toContain(`t.type = 'technology'`)
    expect(sql).toContain(`t.type = 'tag'`)
  })
})

describe('createProject', () => {
  it('creates project with category get-or-create, tags, links, assets, settings', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 2 }]) // 1. status select
      .mockResolvedValueOnce([]) // 2. category select (not found)
      .mockResolvedValueOnce([{ id: 3 }]) // 3. category insert
      .mockResolvedValueOnce([{ n: 1 }]) // 4. MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99, key: 'x', name: 'X', hide_on_website: false }]) // 5. project insert
      .mockResolvedValueOnce([]) // 6. settings insert
      .mockResolvedValueOnce([]) // 7. tag delete
      .mockResolvedValueOnce([{ id: 21 }]) // 8. tag insert
      .mockResolvedValueOnce([]) // 9. taggables insert
      .mockResolvedValueOnce([]) // 10. technology delete
      .mockResolvedValueOnce([{ id: 22 }]) // 11. technology insert
      .mockResolvedValueOnce([]) // 12. taggables insert
      .mockResolvedValueOnce([]) // 13. links delete
      .mockResolvedValueOnce([{ id: 1 }]) // 14. link_type select (github)
      .mockResolvedValueOnce([]) // 15. link insert
      .mockResolvedValueOnce([]) // 16. assets current select
      .mockResolvedValueOnce([{ project: { id: 99, name: 'X', technologies: ['vue'], links: [], assets: [] } }]) // 17. getProjectRow

    const result = await createProject(baseInput())

    expect(result).toEqual({ id: 99, name: 'X', technologies: ['vue'], links: [], assets: [] })
    expect(mockQuery.mock.calls.length).toBe(17)

    const s = sqls()
    expect(s.some((q) => q.includes('INSERT INTO projects'))).toBe(true)
    expect(s.some((q) => q.includes('INSERT INTO categories'))).toBe(true)
    expect(s.some((q) => q.includes('SELECT id FROM categories'))).toBe(true)
    expect(s.some((q) => q.includes('INSERT INTO project_settings'))).toBe(true)
    expect(s.some((q) => q.includes('INSERT INTO tags'))).toBe(true)
    expect(s.some((q) => q.includes('INSERT INTO taggables'))).toBe(true)
    expect(s.some((q) => q.includes('INSERT INTO links'))).toBe(true)

    // project insert: key slug + timestamp, is_public true, hide_on_website false, computed order
    const projectInsert = mockQuery.mock.calls[4]
    expect(projectInsert[0]).toContain('is_public')
    expect(projectInsert[1][0]).toMatch(/^my_project-\d+$/)
    expect(projectInsert[1][5]).toBe(2) // statusId
    expect(projectInsert[1][6]).toBe(3) // categoryId
    expect(projectInsert[1][8]).toBe(1) // sorting_order

    // settings insert params
    expect(mockQuery.mock.calls[5][1]).toEqual([99, 7, true, true, true, true, true, true, true, true])

    // tags stored as JSON in name/slug
    expect(mockQuery.mock.calls[7][1][0]).toBe('["api"]')
    expect(mockQuery.mock.calls[7][1][1]).toBe('tag')
    // taggables morph
    expect(mockQuery.mock.calls[8][1]).toEqual([21, 99, 'App\\Models\\Project'])

    // link got github type key from title
    expect(mockQuery.mock.calls[13][1][0]).toBe('github') // link_types lookup
    expect(mockQuery.mock.calls[14][1][0]).toBe('github') // links.key column
  })

  it('creates a minimal project: no category, empty tags/technologies/links/assets', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([{ n: 1 }]) // MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99 }]) // project insert
      .mockResolvedValueOnce([]) // settings insert
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([{ project: { id: 99, name: 'Solo' } }]) // getProjectRow

    const result = await createProject(
      baseInput({ name: 'Solo', description: undefined, categoryName: undefined, startDate: undefined, endDate: undefined, tags: [], technologies: [], links: [] })
    )

    expect(result).toEqual({ id: 99, name: 'Solo' })
    expect(mockQuery.mock.calls.length).toBe(9)
    const s = sqls()
    expect(s.some((q) => q.includes('INSERT INTO categories'))).toBe(false)
    expect(s.filter((q) => q.includes('INSERT INTO tags')).length).toBe(0)
    expect(s.filter((q) => q.includes('INSERT INTO links')).length).toBe(0)
    expect(s.filter((q) => q.includes('INSERT INTO assets')).length).toBe(0)
  })

  it('creates a project without a status (board allowed none): no status lookup, status_id null', async () => {
    mockQuery
      .mockResolvedValueOnce([{ n: 1 }]) // MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99 }]) // project insert
      .mockResolvedValueOnce([]) // settings insert
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([{ project: { id: 99 } }]) // getProjectRow

    await createProject(
      baseInput({ statusKey: undefined, categoryName: undefined, tags: [], technologies: [], links: [] })
    )

    expect(sqls().some((q) => q.includes('FROM status'))).toBe(false)
    const projectInsert = mockQuery.mock.calls.find((c) => (c[0] as string).includes('INSERT INTO projects'))!
    expect(projectInsert[1][5]).toBeNull()
  })

  it('rejects an unknown status key', async () => {
    mockQuery.mockResolvedValueOnce([]) // status select: not found
    await expect(createProject(baseInput({ statusKey: 'bogus' }))).rejects.toThrow('Invalid status')
  })

  it('reuses an existing category instead of inserting', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([{ id: 3 }]) // category select (found)
      .mockResolvedValueOnce([{ n: 1 }]) // MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99 }]) // project insert
      .mockResolvedValueOnce([]) // settings insert
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([{ project: { id: 99 } }]) // getProjectRow

    await createProject(baseInput({ tags: [], technologies: [], links: [] }))

    expect(mockQuery.mock.calls.length).toBe(10)
    expect(sqls().some((q) => q.includes('INSERT INTO categories'))).toBe(false)
  })

  it('looks up and inserts multi-word category keys with underscores', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // category select (not found)
      .mockResolvedValueOnce([{ id: 3 }]) // category insert
      .mockResolvedValueOnce([{ n: 1 }]) // MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99 }]) // project insert
      .mockResolvedValueOnce([]) // settings insert
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([{ project: { id: 99 } }]) // getProjectRow

    await createProject(baseInput({ categoryName: 'Web Dev', tags: [], technologies: [], links: [] }))

    expect(mockQuery.mock.calls[1][1]).toEqual(['web_dev']) // category SELECT key
    expect(mockQuery.mock.calls[2][1]).toEqual(['Web Dev', 'web_dev', 7]) // INSERT name/key/user_id
  })

  it('reuses an existing board-created underscore category instead of duplicating it', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([{ id: 42 }]) // category select (existing underscore row)
      .mockResolvedValueOnce([{ n: 1 }]) // MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99 }]) // project insert
      .mockResolvedValueOnce([]) // settings insert
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([{ project: { id: 99 } }]) // getProjectRow

    await createProject(baseInput({ categoryName: 'Web Dev', tags: [], technologies: [], links: [] }))

    expect(mockQuery.mock.calls[1][1]).toEqual(['web_dev'])
    expect(mockQuery.mock.calls[3][1][6]).toBe(42) // project insert uses existing category id
    expect(sqls().some((q) => q.includes('INSERT INTO categories'))).toBe(false)
  })

  it('throws when name or userId missing', async () => {
    await expect(createProject(baseInput({ userId: 0, name: '' }))).rejects.toThrow('Project name and user ID are required')
    await expect(createProject(baseInput({ name: '' }))).rejects.toThrow('Project name and user ID are required')
    expect(mockQuery).not.toHaveBeenCalled()
  })

  it('throws on invalid status', async () => {
    mockQuery.mockResolvedValueOnce([]) // status select empty
    await expect(createProject(baseInput())).rejects.toThrow('Invalid status')
    expect(mockQuery.mock.calls.length).toBe(1)
  })

  it('determines link types from titles and creates missing link_types', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([{ n: 1 }]) // MAX(sorting_order)
      .mockResolvedValueOnce([{ id: 99 }]) // project insert
      .mockResolvedValueOnce([]) // settings insert
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // link_types select (github, missing)
      .mockResolvedValueOnce([{ id: 31 }]) // link_types insert
      .mockResolvedValueOnce([]) // link insert
      .mockResolvedValueOnce([{ id: 2 }]) // link_types select (linkedin)
      .mockResolvedValueOnce([]) // link insert
      .mockResolvedValueOnce([{ id: 3 }]) // link_types select (liveurl)
      .mockResolvedValueOnce([]) // link insert
      .mockResolvedValueOnce([{ id: 3 }]) // link_types select (liveurl)
      .mockResolvedValueOnce([]) // link insert
      .mockResolvedValueOnce([{ id: 4 }]) // link_types select (portfolio)
      .mockResolvedValueOnce([]) // link insert
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([{ project: { id: 99 } }]) // getProjectRow

    await createProject(
      baseInput({
        categoryName: undefined,
        tags: [],
        technologies: [],
        links: [
          { title: 'My Github Repo', url: 'https://github.com/a/b' },
          { title: 'LinkedIn Profile', url: 'https://linkedin.com/in/a' },
          { title: 'Live Site', url: 'https://example.com' },
          { title: 'Project Page', url: 'https://example.com/p' },
          { title: 'Personal Blog', url: 'https://blog.example.com' },
        ],
      })
    )

    expect(mockQuery.mock.calls.length).toBe(20)
    const linkTypeKeys = mockQuery.mock.calls
      .filter((c) => (c[0] as string).includes('SELECT id FROM link_types') || (c[0] as string).includes('INSERT INTO link_types'))
      .map((c) => c[1][0])
    expect(linkTypeKeys).toEqual(['github', 'github', 'linkedin', 'liveurl', 'liveurl', 'portfolio'])

    const linkInsertKeys = mockQuery.mock.calls
      .filter((c) => (c[0] as string).includes('INSERT INTO links'))
      .map((c) => c[1][0])
    expect(linkInsertKeys).toEqual(['github', 'linkedin', 'liveurl', 'liveurl', 'portfolio'])
  })
})

describe('updateProject', () => {
  it('clears the status when none is given', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership check
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValue([]) // settings/tags/links/assets
    await updateProject(5, baseInput({ statusKey: undefined, categoryName: undefined, tags: [], technologies: [], links: [] })).catch(() => {})
    expect(sqls().some((q) => q.includes('FROM status'))).toBe(false)
    const update = mockQuery.mock.calls.find((c) => (c[0] as string).includes('UPDATE projects SET'))!
    expect(update[1][4]).toBeNull()
  })

  it('updates project, settings, tags, links and inserts new assets', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // 1. ownership check
      .mockResolvedValueOnce([{ id: 2 }]) // 2. status select
      .mockResolvedValueOnce([]) // 3. category select (not found)
      .mockResolvedValueOnce([{ id: 3 }]) // 4. category insert
      .mockResolvedValueOnce([]) // 5. projects update
      .mockResolvedValueOnce([]) // 6. settings update
      .mockResolvedValueOnce([]) // 7. tag delete
      .mockResolvedValueOnce([{ id: 21 }]) // 8. tag insert
      .mockResolvedValueOnce([]) // 9. taggables insert
      .mockResolvedValueOnce([]) // 10. technology delete
      .mockResolvedValueOnce([]) // 11. links delete
      .mockResolvedValueOnce([{ id: 2 }]) // 12. link_types select (linkedin)
      .mockResolvedValueOnce([]) // 13. link insert
      .mockResolvedValueOnce([]) // 14. assets current select
      .mockResolvedValueOnce([{ id: 9 }]) // 15. asset_types select (images)
      .mockResolvedValueOnce([]) // 16. asset insert
      .mockResolvedValueOnce([{ project: { id: 5, name: 'Updated' } }]) // 17. getProjectRow

    const result = await updateProject(
      5,
      baseInput({
        name: 'Updated',
        technologies: [],
        links: [{ title: 'LinkedIn Profile', url: 'https://linkedin.com/in/a' }],
        assets: [
          { url: 'http://minio:4810/projectsdashboard/u/images/new.png', display_name: 'new.png', size: 5, mime_type: 'image/png', type: 'images' },
        ],
      })
    )

    expect(result).toEqual({ id: 5, name: 'Updated' })
    expect(mockQuery.mock.calls.length).toBe(17)
    const s = sqls()
    expect(s.some((q) => q.includes('UPDATE projects'))).toBe(true)
    expect(s.some((q) => q.includes('UPDATE project_settings'))).toBe(true)
    expect(s.some((q) => q.includes('INSERT INTO assets'))).toBe(true)

    expect(mockQuery.mock.calls[11][1][0]).toBe('linkedin')
    expect(mockQuery.mock.calls[14][1][0]).toBe('images')
  })

  it('updates a minimal project with no category or related data', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValueOnce([]) // settings update
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([{ project: { id: 5 } }]) // getProjectRow

    await updateProject(
      5,
      baseInput({ name: 'Min', description: undefined, categoryName: undefined, startDate: undefined, endDate: undefined, tags: [], technologies: [], links: [] })
    )

    expect(mockQuery.mock.calls.length).toBe(9)

    // an explicit [] is the user clearing their tags — it must still delete
    const tagDeletes = mockQuery.mock.calls.filter(
      (c) => (c[0] as string).includes('DELETE FROM tags') && (c[1] as unknown[])[2] === 'tag'
    )
    expect(tagDeletes).toHaveLength(1)
  })

  it('passes tags through to syncTags as a single JSON row', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // 1. ownership
      .mockResolvedValueOnce([{ id: 2 }]) // 2. status
      .mockResolvedValueOnce([]) // 3. projects update
      .mockResolvedValueOnce([]) // 4. settings update
      .mockResolvedValueOnce([]) // 5. tag delete
      .mockResolvedValueOnce([{ id: 21 }]) // 6. tag insert
      .mockResolvedValueOnce([]) // 7. taggables insert
      .mockResolvedValueOnce([]) // 8. technology delete
      .mockResolvedValueOnce([]) // 9. links delete
      .mockResolvedValueOnce([]) // 10. assets current select
      .mockResolvedValueOnce([{ project: { id: 5 } }]) // 11. getProjectRow

    await updateProject(5, baseInput({ categoryName: undefined, tags: ['api', 'web'], technologies: [], links: [] }))

    const tagInsert = mockQuery.mock.calls.find((c) => (c[0] as string).includes('INSERT INTO tags'))
    expect(tagInsert![1][0]).toBe('["api","web"]')
    expect(tagInsert![1][1]).toBe('tag')

    const taggable = mockQuery.mock.calls.find((c) => (c[0] as string).includes('INSERT INTO taggables'))
    expect(taggable![1]).toEqual([21, 5, 'App\\Models\\Project'])
  })

  it('skips tag sync when the caller omits tags, so stored rows survive', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // 1. ownership
      .mockResolvedValueOnce([{ id: 2 }]) // 2. status
      .mockResolvedValueOnce([]) // 3. projects update
      .mockResolvedValueOnce([]) // 4. settings update
      .mockResolvedValueOnce([]) // 5. technology delete
      .mockResolvedValueOnce([]) // 6. links delete
      .mockResolvedValueOnce([]) // 7. assets current select
      .mockResolvedValueOnce([{ project: { id: 5 } }]) // 8. getProjectRow

    await updateProject(
      5,
      baseInput({ categoryName: undefined, tags: undefined as unknown as string[], technologies: [], links: [] })
    )

    expect(mockQuery.mock.calls.length).toBe(8)
    const tagDeletes = mockQuery.mock.calls.filter(
      (c) => (c[0] as string).includes('DELETE FROM tags') && (c[1] as unknown[])[2] === 'tag'
    )
    expect(tagDeletes).toHaveLength(0)
    expect(mockQuery.mock.calls.some((c) => (c[0] as string).includes('INSERT INTO taggables'))).toBe(false)

    // technologies are unaffected by the guard
    const techDeletes = mockQuery.mock.calls.filter(
      (c) => (c[0] as string).includes('DELETE FROM tags') && (c[1] as unknown[])[2] === 'technology'
    )
    expect(techDeletes).toHaveLength(1)
  })

  it('reads tags back on the returned project row', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // 1. ownership
      .mockResolvedValueOnce([{ id: 2 }]) // 2. status
      .mockResolvedValueOnce([]) // 3. projects update
      .mockResolvedValueOnce([]) // 4. settings update
      .mockResolvedValueOnce([]) // 5. tag delete
      .mockResolvedValueOnce([]) // 6. technology delete
      .mockResolvedValueOnce([]) // 7. links delete
      .mockResolvedValueOnce([]) // 8. assets current select
      .mockResolvedValueOnce([{ project: { id: 5, tags: ['api'], technologies: ['vue'] } }]) // 9. getProjectRow

    const result = await updateProject(5, baseInput({ categoryName: undefined, tags: [], technologies: [], links: [] }))

    expect(result).toEqual({ id: 5, tags: ['api'], technologies: ['vue'] })

    const rowSql = mockQuery.mock.calls[mockQuery.mock.calls.length - 1][0] as string
    expect(rowSql).toContain(`'tags',`)
    expect(rowSql).toContain(`t.type = 'tag'`)
    expect(rowSql).toContain(`t.type = 'technology'`)
  })

  it('throws when project is not owned by user', async () => {
    mockQuery.mockResolvedValueOnce([]) // ownership check empty
    await expect(updateProject(5, baseInput())).rejects.toThrow('Project not found')
    expect(mockQuery.mock.calls.length).toBe(1)
  })

  it('throws on invalid status', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 5 }]) // ownership
    mockQuery.mockResolvedValueOnce([]) // status select empty
    await expect(updateProject(5, baseInput())).rejects.toThrow('Invalid status')
    expect(mockQuery.mock.calls.length).toBe(2)
  })

  it('throws when project row cannot be re-fetched', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValueOnce([]) // settings update
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
      .mockResolvedValueOnce([]) // getProjectRow empty
    await expect(updateProject(5, baseInput({ categoryName: undefined, tags: [], technologies: [], links: [] }))).rejects.toThrow('Project not found')
  })

  it('deletes removed assets from DB and MinIO, stripping the minio prefix from object keys', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValueOnce([]) // settings update
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([
        { id: 10, filename: 'http://minio:4810/projectsdashboard/u/images/old.png' },
        { id: 11, filename: 'https://other.example.com/weird.png' },
      ]) // assets current select
      .mockResolvedValueOnce([]) // delete asset 10
      .mockResolvedValueOnce([]) // delete asset 11
      .mockResolvedValueOnce([{ project: { id: 5 } }]) // getProjectRow

    await updateProject(5, baseInput({ categoryName: undefined, tags: [], technologies: [], links: [], assets: [] }))

    expect(mockDeleteFile).toHaveBeenCalledTimes(2)
    expect(mockDeleteFile.mock.calls[0]).toEqual(['projectsdashboard', 'u/images/old.png'])
    expect(mockDeleteFile.mock.calls[1]).toEqual(['projectsdashboard', 'https://other.example.com/weird.png'])

    const deletes = mockQuery.mock.calls.filter((c) => (c[0] as string).includes('DELETE FROM assets'))
    expect(deletes.length).toBe(2)
    expect(deletes[0][1]).toEqual([10])
    expect(deletes[1][1]).toEqual([11])
  })

  it('keeps assets whose filename is still in the submitted list', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValueOnce([]) // settings update
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([{ id: 12, filename: 'http://minio:4810/projectsdashboard/u/images/keep.png' }]) // current assets
      .mockResolvedValueOnce([{ project: { id: 5 } }]) // getProjectRow

    await updateProject(
      5,
      baseInput({
        categoryName: undefined,
        tags: [],
        technologies: [],
        links: [],
        assets: [{ url: 'http://minio:4810/projectsdashboard/u/images/keep.png', display_name: 'keep.png', size: 1, mime_type: 'image/png', type: 'images' }],
      })
    )

    expect(mockDeleteFile).not.toHaveBeenCalled()
    expect(sqls().some((q) => q.includes('DELETE FROM assets'))).toBe(false)
    // The kept row must not be re-inserted — every save PUTs the full asset
    // list, so re-inserting would append a duplicate row per asset per save.
    expect(sqls().some((q) => q.includes('INSERT INTO assets'))).toBe(false)
  })

  it('skips re-inserting already-stored asset filenames but still inserts genuinely new ones', async () => {
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValueOnce([]) // settings update
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([
        { id: 10, filename: 'http://minio:4810/projectsdashboard/u/images/a.png' },
        { id: 11, filename: 'http://minio:4810/projectsdashboard/u/images/b.png' },
      ]) // current assets
      .mockResolvedValueOnce([{ id: 9 }]) // asset_types select (images, for the new asset only)
      .mockResolvedValueOnce([]) // asset insert (new asset only)
      .mockResolvedValueOnce([{ project: { id: 5 } }]) // getProjectRow

    await updateProject(
      5,
      baseInput({
        categoryName: undefined,
        tags: [],
        technologies: [],
        links: [],
        assets: [
          { url: 'http://minio:4810/projectsdashboard/u/images/a.png', display_name: 'a.png', size: 1, mime_type: 'image/png', type: 'images' },
          { url: 'http://minio:4810/projectsdashboard/u/images/b.png', display_name: 'b.png', size: 1, mime_type: 'image/png', type: 'images' },
          { url: 'http://minio:4810/projectsdashboard/u/images/c.png', display_name: 'c.png', size: 1, mime_type: 'image/png', type: 'images' },
        ],
      })
    )

    expect(mockDeleteFile).not.toHaveBeenCalled()
    expect(sqls().some((q) => q.includes('DELETE FROM assets'))).toBe(false)

    const inserts = mockQuery.mock.calls.filter((c) => (c[0] as string).includes('INSERT INTO assets'))
    expect(inserts).toHaveLength(1)
    expect(inserts[0][1]).toEqual([5, 'c.png', 'http://minio:4810/projectsdashboard/u/images/c.png', 9])

    // exactly one asset_types lookup — the two kept rows are not touched at all
    const typeLookups = mockQuery.mock.calls.filter((c) => (c[0] as string).includes('SELECT id FROM asset_types'))
    expect(typeLookups).toHaveLength(1)
  })

  it('continues when MinIO delete fails, still deleting the DB row', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockDeleteFile.mockRejectedValueOnce(new Error('boom'))
    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValueOnce([]) // settings update
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([{ id: 10, filename: 'http://minio:4810/projectsdashboard/u/images/old.png' }]) // current assets
      .mockResolvedValueOnce([]) // delete asset row
      .mockResolvedValueOnce([{ project: { id: 5 } }]) // getProjectRow

    await expect(updateProject(5, baseInput({ categoryName: undefined, tags: [], technologies: [], links: [], assets: [] }))).resolves.toEqual({ id: 5 })

    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(sqls().some((q) => q.includes('DELETE FROM assets'))).toBe(true)
    errorSpy.mockRestore()
  })

  it('determines asset types from filename extension or mime type', async () => {
    const variants = [
      { url: 'x.png', mime: '', expectedKey: 'images' },
      { url: 'x.zzz', mime: 'image/jpeg', expectedKey: 'images' },
      { url: 'x.mp4', mime: '', expectedKey: 'videos' },
      { url: 'x.zzz', mime: 'video/mp4', expectedKey: 'videos' },
      { url: 'x.zzz', mime: 'application/x-thing', expectedKey: 'others' },
      { url: 'x.pdf', mime: '', expectedKey: 'documents' },
      { url: 'x/', mime: '', expectedKey: 'others' },
    ]

    mockQuery
      .mockResolvedValueOnce([{ id: 5 }]) // ownership
      .mockResolvedValueOnce([{ id: 2 }]) // status
      .mockResolvedValueOnce([]) // projects update
      .mockResolvedValueOnce([]) // settings update
      .mockResolvedValueOnce([]) // tag delete
      .mockResolvedValueOnce([]) // technology delete
      .mockResolvedValueOnce([]) // links delete
      .mockResolvedValueOnce([]) // assets current select
    for (let i = 0; i < variants.length; i++) {
      mockQuery
        .mockResolvedValueOnce([{ id: 100 + i }]) // asset_types select
        .mockResolvedValueOnce([]) // asset insert
    }
    mockQuery.mockResolvedValueOnce([{ project: { id: 5 } }]) // getProjectRow

    await updateProject(
      5,
      baseInput({
        categoryName: undefined,
        tags: [],
        technologies: [],
        links: [],
        assets: variants.map((v) => ({ url: v.url, display_name: v.url, size: 1, mime_type: v.mime, type: '' })),
      })
    )

    const assetTypeKeys = mockQuery.mock.calls
      .filter((c) => (c[0] as string).includes('SELECT id FROM asset_types'))
      .map((c) => c[1][0])
    expect(assetTypeKeys).toEqual(variants.map((v) => v.expectedKey))
  })
})

describe('deleteProject', () => {
  it('soft deletes the project', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 5 }])
    await deleteProject(5, 7)
    const sql = mockQuery.mock.calls[0][0] as string
    expect(sql).toMatch(/UPDATE projects/)
    expect(sql).toMatch(/deleted_at = NOW/)
    expect(mockQuery.mock.calls[0][1]).toEqual([5, 7])
  })

  it('throws when project is missing', async () => {
    mockQuery.mockResolvedValueOnce([])
    await expect(deleteProject(5, 7)).rejects.toThrow('Project not found')
  })
})

describe('updateSortingOrders', () => {
  it('updates sorting_order per project in given order for non-hidden projects', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 5 }, { id: 6 }, { id: 8 }]) // ownership check
    mockQuery.mockResolvedValue([]) // per-project UPDATEs
    await updateSortingOrders(7, [5, 6, 8])
    expect(mockQuery.mock.calls.length).toBe(4) // 1 ownership check + 3 updates
    expect(mockQuery.mock.calls[1][1]).toEqual([0, 5, 7])
    expect(mockQuery.mock.calls[2][1]).toEqual([1, 6, 7])
    expect(mockQuery.mock.calls[3][1]).toEqual([2, 8, 7])
    expect(mockQuery.mock.calls[0][0]).toContain('hide_on_website = FALSE')
  })

  it('rejects hidden or inaccessible projects in the list', async () => {
    mockQuery.mockResolvedValue([]) // ownership check resolves [] → length mismatch
    await expect(updateSortingOrders(7, [5])).rejects.toThrow('Some projects are not valid for reordering')
  })
})
