import { requireUser } from '../utils/auth'
import { defineEventHandler, getQuery, createError } from 'h3'
import { deleteProject } from '../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const projectId = Number(getQuery(event).id)
    const userId = requireUser(event).id
    if (!projectId || !userId) {
      throw createError({ statusCode: 400, statusMessage: 'Project ID and user ID are required' })
    }
    await deleteProject(projectId, userId)
    return { success: true }
  } catch (error: any) {
    console.error('Error deleting project:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to delete project' })
  }
})
