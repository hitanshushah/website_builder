import { describe, it, expect } from 'vitest'
import { filterProjects, sortProjects } from '../../../app/composables/useProjectFilters'

const projects = [
  { id: 1, name: 'Alpha', description: 'api tool', category: 'Web', status: 'finished', technologies: ['vue'], created_at: '2026-01-01', updated_at: '2026-02-01', links: [], assets: [] },
  { id: 2, name: 'Beta', description: 'mobile app', category: 'Mobile', status: 'planning', technologies: ['react'], created_at: '2026-03-01', updated_at: '2026-04-01', links: [], assets: [] },
  { id: 3, name: 'Gamma', description: 'other', category: 'Web', status: 'inprogress', technologies: ['vue', 'node'], created_at: '2026-05-01', updated_at: '2026-01-15', links: [], assets: [] },
] as any

describe('filterProjects', () => {
  it('matches search on name and description', () => {
    expect(filterProjects(projects, { search: 'API', categories: [], statuses: [], technologies: [] }).map((p) => p.id)).toEqual([1])
    expect(filterProjects(projects, { search: 'alpha', categories: [], statuses: [], technologies: [] }).map((p) => p.id)).toEqual([1])
  })
  it('filters by category, status, technology (any-match)', () => {
    expect(filterProjects(projects, { search: '', categories: ['Web'], statuses: [], technologies: [] }).map((p) => p.id)).toEqual([1, 3])
    expect(filterProjects(projects, { search: '', categories: [], statuses: ['finished', 'planning'], technologies: [] }).map((p) => p.id)).toEqual([1, 2])
    expect(filterProjects(projects, { search: '', categories: [], statuses: [], technologies: ['node'] }).map((p) => p.id)).toEqual([3])
  })
  it('returns all when no criteria', () => {
    expect(filterProjects(projects, { search: '', categories: [], statuses: [], technologies: [] })).toHaveLength(3)
  })
  it('handles projects with missing description', () => {
    const mixed = [{ id: 9, name: 'NoDesc', category: 'Web', status: 'planning', technologies: [] } as any]
    expect(filterProjects(mixed, { search: 'nodesc', categories: [], statuses: [], technologies: [] }).map((p) => p.id)).toEqual([9])
    expect(filterProjects(mixed, { search: '', categories: [], statuses: [], technologies: ['vue'] })).toHaveLength(0)
  })
})

describe('sortProjects', () => {
  it('sorts newest first by default and by name', () => {
    expect(sortProjects(projects, 'created_at_desc').map((p) => p.id)).toEqual([3, 2, 1])
    expect(sortProjects(projects, 'name_asc').map((p) => p.id)).toEqual([1, 2, 3])
    expect(sortProjects(projects, 'updated_at_asc').map((p) => p.id)).toEqual([3, 1, 2])
  })
  it('sorts by the remaining sort keys', () => {
    expect(sortProjects(projects, 'name_desc').map((p) => p.id)).toEqual([3, 2, 1])
    expect(sortProjects(projects, 'created_at_asc').map((p) => p.id)).toEqual([1, 2, 3])
    expect(sortProjects(projects, 'updated_at_desc').map((p) => p.id)).toEqual([2, 1, 3])
  })
  it('falls back to newest first for unknown sort keys', () => {
    expect(sortProjects(projects, 'whatever').map((p) => p.id)).toEqual([3, 2, 1])
  })
  it('does not mutate the input array', () => {
    const copy = [...projects]
    sortProjects(projects, 'name_asc')
    expect(projects).toEqual(copy)
  })
})
