import { describe, it, expect, vi, beforeEach } from 'vitest'

// Legacy handlers rely on Nitro auto-imports; define them before the handler modules load.
const { readBody, getQuery } = vi.hoisted(() => {
  const g = globalThis as any
  const readBody = vi.fn()
  const getQuery = vi.fn()
  g.defineEventHandler = (handler: unknown) => handler
  g.createError = (opts: { statusCode: number; statusMessage?: string }) => Object.assign(new Error(opts.statusMessage), opts)
  g.readBody = readBody
  g.getQuery = getQuery
  return { readBody, getQuery }
})

vi.mock('../../../server/db/courses', () => ({
  createCourses: vi.fn().mockResolvedValue([{ id: 1 }]),
  updateCourse: vi.fn().mockResolvedValue({ id: 1 }),
  deleteCourse: vi.fn().mockResolvedValue(undefined),
  toggleHideOnWebsite: vi.fn().mockResolvedValue({ id: 1 }),
}))
const requireOwnership = vi.fn()
vi.mock('../../../server/utils/auth', () => ({
  requireUser: (event: any) => {
    if (!event?.context?.user) throw Object.assign(new Error('Not authenticated'), { statusCode: 401 })
    return event.context.user
  },
  requireOwnership: (...args: unknown[]) => requireOwnership(...args),
}))

import postHandler from '../../../server/api/courses.post'
import deleteHandler from '../../../server/api/courses.delete'
import toggleHandler from '../../../server/api/courses.toggle'
import putHandler from '../../../server/api/courses.put'
import { createCourses, deleteCourse, updateCourse } from '../../../server/db/courses'

const authed = () => ({ context: { user: { id: 7 } } }) as any

beforeEach(() => {
  vi.clearAllMocks()
  requireOwnership.mockResolvedValue(1)
})

describe('courses API', () => {
  it('creates courses for the signed-in user, ignoring a body userId', async () => {
    readBody.mockResolvedValue({ userId: 999, courses: [{ name: 'Vue' }] })
    await postHandler(authed())
    expect(vi.mocked(createCourses).mock.calls[0][0]).toBe(7)
  })

  it('requires a non-empty courses array', async () => {
    readBody.mockResolvedValue({ courses: [] })
    await expect(postHandler(authed())).rejects.toMatchObject({ statusCode: 400 })
  })

  it('checks ownership before deleting', async () => {
    getQuery.mockReturnValue({ id: '5' })
    await deleteHandler(authed())
    expect(requireOwnership).toHaveBeenCalledWith(expect.anything(), 'courses', '5')
    expect(deleteCourse).toHaveBeenCalledWith(5)
  })

  it('does not delete another user\'s course', async () => {
    getQuery.mockReturnValue({ id: '5' })
    requireOwnership.mockRejectedValue(Object.assign(new Error('Not found'), { statusCode: 404 }))
    await expect(deleteHandler(authed())).rejects.toMatchObject({ statusCode: 404 })
    expect(deleteCourse).not.toHaveBeenCalled()
  })

  it('checks ownership before toggling and updating', async () => {
    readBody.mockResolvedValue({ id: 5, name: 'Vue' })
    await toggleHandler(authed())
    await putHandler(authed()).catch(() => {})
    expect(requireOwnership).toHaveBeenNthCalledWith(1, expect.anything(), 'courses', 5)
    expect(requireOwnership).toHaveBeenNthCalledWith(2, expect.anything(), 'courses', 5)
  })

  it('blocks a foreign update', async () => {
    readBody.mockResolvedValue({ id: 5, name: 'Vue' })
    requireOwnership.mockRejectedValue(Object.assign(new Error('Not found'), { statusCode: 404 }))
    await expect(putHandler(authed())).rejects.toMatchObject({ statusCode: 404 })
    expect(updateCourse).not.toHaveBeenCalled()
  })
})
