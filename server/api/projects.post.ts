import { requireUser } from '../utils/auth'
import { defineEventHandler, readBody, createError } from 'h3'
import { createProject } from '../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    body.userId = requireUser(event).id // never trust a client-sent user id
    const { userId, name, description, categoryName, startDate, endDate, statusKey, tags = [], technologies = [], links = [], assets = [], settings } = body

    if (!userId || !name) {
      throw createError({ statusCode: 400, statusMessage: 'Project name is required' })
    }
    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      throw createError({ statusCode: 400, statusMessage: 'End date must be after start date' })
    }
    const allSettings = {
      showDescription: settings?.showDescription ?? true,
      showCategory: settings?.showCategory ?? true,
      showStatus: settings?.showStatus ?? true,
      showDates: settings?.showDates ?? true,
      showTags: settings?.showTags ?? true,
      showTechnologies: settings?.showTechnologies ?? true,
      showLinks: settings?.showLinks ?? true,
      showAssets: settings?.showAssets ?? true,
    }

    const project = await createProject({ userId, name, description, categoryName, startDate, endDate, statusKey, tags, technologies, links, assets, settings: allSettings })
    return { success: true, data: project }
  } catch (error: any) {
    console.error('Error creating project:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to create project' })
  }
})
