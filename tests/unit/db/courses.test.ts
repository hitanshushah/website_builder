import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }))
vi.mock('../../../server/db/db', () => ({ query: mockQuery }))

import { createCourses, updateCourse, deleteCourse, toggleHideOnWebsite } from '../../../server/db/courses'

beforeEach(() => mockQuery.mockReset())

const input = { name: '  Vue Mastery  ', description: ' Deep dive ', start_date: '2026-01-01', end_date: '2026-03-01', institute_name: ' Coursera ', certificate_pdf: ' https://x/c.pdf ', hide_on_website: false }

describe('createCourses', () => {
  it('inserts each course on the user\'s profile with trimmed fields', async () => {
    mockQuery
      .mockResolvedValueOnce([{ profile_id: 3 }])
      .mockResolvedValueOnce([{ id: 10, name: 'Vue Mastery' }])
      .mockResolvedValueOnce([{ id: 11, name: 'Nuxt' }])

    const result = await createCourses(6, [input, { ...input, name: 'Nuxt' }])

    expect(result.map((c) => c.id)).toEqual([10, 11])
    expect(mockQuery.mock.calls[0][1]).toEqual([6])
    expect(mockQuery.mock.calls[1][0]).toContain('INSERT INTO courses')
    expect(mockQuery.mock.calls[1][1]).toEqual([3, 'Vue Mastery', 'Deep dive', '2026-01-01', '2026-03-01', 'Coursera', 'https://x/c.pdf', false])
  })

  it('rejects a course without a name', async () => {
    mockQuery.mockResolvedValueOnce([{ profile_id: 3 }])
    await expect(createCourses(6, [{ ...input, name: '   ' }])).rejects.toThrow('Course name is required')
  })

  it('fails when the user has no profile', async () => {
    mockQuery.mockResolvedValueOnce([])
    await expect(createCourses(6, [input])).rejects.toThrow('Profile not found')
  })
})

describe('updateCourse / deleteCourse / toggleHideOnWebsite', () => {
  it('updates a live course', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 10 }])
    await updateCourse(10, input)
    expect(mockQuery.mock.calls[0][0]).toMatch(/UPDATE courses[\s\S]*deleted_at IS NULL/)
    expect(mockQuery.mock.calls[0][1][0]).toBe(10)
  })

  it('soft deletes', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 10 }])
    await deleteCourse(10)
    expect(mockQuery.mock.calls[0][0]).toMatch(/SET deleted_at = CURRENT_TIMESTAMP/)
  })

  it('toggles visibility', async () => {
    mockQuery.mockResolvedValueOnce([{ id: 10, hide_on_website: true }])
    await expect(toggleHideOnWebsite(10)).resolves.toEqual({ id: 10, hide_on_website: true })
  })

  it('reports missing rows', async () => {
    mockQuery.mockResolvedValue([])
    await expect(updateCourse(99, input)).rejects.toThrow('not found')
    await expect(deleteCourse(99)).rejects.toThrow('not found')
    await expect(toggleHideOnWebsite(99)).rejects.toThrow('not found')
  })
})
