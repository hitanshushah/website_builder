import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }))

vi.mock('../../../server/db/db', () => ({ query: mockQuery }))

import { getProjectsBoardData, getPublicWebsiteData } from '../../../server/db/getProjectsBoardData'

const EMPTY_RESULT = [
  {
    result: {
      userProfile: {},
      projects: [],
      certifications: [],
      achievements: [],
      experiences: [],
      publications: [],
      skills: [],
      categories: [],
      technologies: [],
      education: [],
    },
  },
]

beforeEach(() => {
  mockQuery.mockReset()
})

const sqlOf = (callIndex = 0) => mockQuery.mock.calls[callIndex][0] as string

describe('getProjectsBoardData projections', () => {
  it('projects both tags and technologies per project', async () => {
    mockQuery.mockResolvedValueOnce(EMPTY_RESULT)
    await getProjectsBoardData(7)

    const sql = sqlOf()
    expect(sql).toContain(`'technologies',`)
    expect(sql).toContain(`'tags',`)
    expect(sql).toContain(`t.type = 'technology'`)
    expect(sql).toContain(`t.type = 'tag'`)
    expect(mockQuery.mock.calls[0][1]).toEqual([7])
  })

  it('reads street back in the user_profile CTE', async () => {
    mockQuery.mockResolvedValueOnce(EMPTY_RESULT)
    await getProjectsBoardData(7)

    const sql = sqlOf()
    expect(sql).toContain('p.street')
    expect(sql).toContain('p.city')
  })

  it('keeps the public website query at parity with the board query', async () => {
    mockQuery.mockResolvedValueOnce(EMPTY_RESULT)
    await getPublicWebsiteData(7)

    const sql = sqlOf()
    expect(sql).toContain(`'tags',`)
    expect(sql).toContain(`t.type = 'tag'`)
    expect(sql).toContain('p.street')
  })

  it('does not filter projects on is_public in either query', async () => {
    mockQuery.mockResolvedValueOnce(EMPTY_RESULT)
    await getProjectsBoardData(7)
    expect(sqlOf()).not.toMatch(/is_public\s*=\s*TRUE/)

    mockQuery.mockResolvedValueOnce(EMPTY_RESULT)
    await getPublicWebsiteData(7)
    expect(sqlOf(1)).not.toMatch(/is_public\s*=\s*TRUE/)
  })

  it('orders projects by sorting_order then created_at in both queries', async () => {
    mockQuery.mockResolvedValueOnce(EMPTY_RESULT)
    await getProjectsBoardData(7)
    expect(sqlOf()).toContain('ORDER BY pr.sorting_order ASC, pr.created_at DESC')

    mockQuery.mockResolvedValueOnce(EMPTY_RESULT)
    await getPublicWebsiteData(7)
    expect(sqlOf(1)).toContain('ORDER BY pr.sorting_order ASC, pr.created_at DESC')
  })

  it('throws when no row comes back', async () => {
    mockQuery.mockResolvedValueOnce([])
    await expect(getProjectsBoardData(7)).rejects.toThrow('No data found for user')
  })
})
