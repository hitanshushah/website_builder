import type { Project } from '~/types'

export interface ProjectFilterCriteria {
  search: string
  categories: string[]
  statuses: string[]
  technologies: string[]
}

export function filterProjects(projects: Project[], criteria: ProjectFilterCriteria): Project[] {
  const search = criteria.search.trim().toLowerCase()
  return projects.filter((p) => {
    if (search && !(p.name.toLowerCase().includes(search) || (p.description || '').toLowerCase().includes(search))) return false
    if (criteria.categories.length && !criteria.categories.includes(p.category || '')) return false
    if (criteria.statuses.length && !criteria.statuses.includes(p.status || '')) return false
    if (criteria.technologies.length && !p.technologies.some((t) => criteria.technologies.includes(t))) return false
    return true
  })
}

export function sortProjects(projects: Project[], sortBy: string): Project[] {
  const copy = [...projects]
  switch (sortBy) {
    case 'created_at_asc':
      return copy.sort((a, b) => a.created_at.localeCompare(b.created_at))
    case 'updated_at_desc':
      return copy.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    case 'updated_at_asc':
      return copy.sort((a, b) => a.updated_at.localeCompare(b.updated_at))
    case 'name_asc':
      return copy.sort((a, b) => a.name.localeCompare(b.name))
    case 'name_desc':
      return copy.sort((a, b) => b.name.localeCompare(a.name))
    case 'created_at_desc':
    default:
      return copy.sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
}
