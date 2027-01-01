import { describe, it, expect, vi, beforeEach } from 'vitest'

import { processTemplateData } from '../../../app/composables/useTemplateData'

// processTemplateData reads the runtime config for the website domain suffix.
vi.stubGlobal('useRuntimeConfig', () => ({
  public: {
    webbstyleDomain: 'webbstyle.com',
  },
}))

const ALL_VISIBLE = {
  showDescription: true,
  showCategory: true,
  showStatus: true,
  showDates: true,
  showTags: true,
  showTechnologies: true,
  showLinks: true,
  showAssets: true,
}

const project = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  key: 'p1',
  name: 'Project',
  hide_on_website: false,
  is_public: true,
  links: [],
  assets: [],
  technologies: [],
  tags: [],
  created_at: '2024-01-01',
  updated_at: '2024-01-01',
  ...overrides,
})

const boardData = (overrides: Record<string, unknown> = {}) =>
  ({
    userProfile: { user_id: 1, username: 'user', email: 'user@example.com' },
    projects: [],
    skills: [],
    education: [],
    experiences: [],
    achievements: [],
    certifications: [],
    publications: [],
    categories: [],
    technologies: [],
    ...overrides,
  }) as any

beforeEach(() => {
  vi.stubGlobal('useRuntimeConfig', () => ({
    public: {
      webbstyleDomain: 'webbstyle.com',
    },
  }))
})

describe('processTemplateData project settings', () => {
  it('normalizes snake_case settings to camelCase booleans', () => {
    const data = boardData({
      projects: [
        project({
          settings: { show_description: false, show_assets: false, show_links: true },
        }),
      ],
    })

    const processed = processTemplateData(data)!
    expect(processed.projects[0].settings).toEqual({
      ...ALL_VISIBLE,
      showDescription: false,
      showAssets: false,
    })
  })

  it('defaults every setting to visible when no settings row exists', () => {
    const data = boardData({ projects: [project()] })

    const processed = processTemplateData(data)!
    expect(processed.projects[0].settings).toEqual(ALL_VISIBLE)
  })

  it('defaults to visible for settings the API did not return', () => {
    const data = boardData({ projects: [project({ settings: { show_tags: false } })] })

    const processed = processTemplateData(data)!
    expect(processed.projects[0].settings.showTags).toBe(false)
    expect(processed.projects[0].settings.showDescription).toBe(true)
    expect(processed.projects[0].settings.showAssets).toBe(true)
  })

  it('drops projects hidden from the website', () => {
    const data = boardData({
      projects: [
        project({ id: 1 }),
        project({ id: 2, hide_on_website: true }),
      ],
    })

    const processed = processTemplateData(data)!
    expect(processed.projects.map(p => p.id)).toEqual([1])
  })
})

describe('processTemplateData user profile URLs', () => {
  it('suffixes the website url with the webbstyle domain', () => {
    const data = boardData({
      userProfile: {
        user_id: 1,
        username: 'user',
        email: 'user@example.com',
        website_url: 'mysite',
        share_website: true,
      },
    })

    const processed = processTemplateData(data)!
    expect(processed.userProfile.website_url).toBe('mysite.webbstyle.com')
  })

  it('never builds a projects board url', () => {
    const data = boardData({
      userProfile: {
        user_id: 1,
        username: 'user',
        email: 'user@example.com',
        projects_board_url: 'myboard',
      },
    })

    const processed = processTemplateData(data)!
    expect(processed.userProfile.projects_board_url).not.toBe('myboard.projectsboard.live')
  })
})

describe('processTemplateData courses', () => {
  const course = (id: number, hide_on_website = false) => ({ id, name: `Course ${id}`, institute_name: 'Uni', hide_on_website })

  it('passes visible courses to templates and drops hidden ones', () => {
    const processed = processTemplateData(boardData({ courses: [course(1), course(2, true), course(3)] }))!
    expect(processed.courses.map((c) => c.id)).toEqual([1, 3])
  })

  it('returns an empty list when the API has no courses (older payloads)', () => {
    expect(processTemplateData(boardData())!.courses).toEqual([])
  })
})
