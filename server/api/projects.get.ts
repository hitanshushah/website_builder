import { defineEventHandler, getQuery, createError } from 'h3'
import { getAllProjects } from '../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const userId = Number(getQuery(event).userId)
    if (!userId) {
      throw createError({ statusCode: 401, statusMessage: 'User not authenticated' })
    }
    const projects = await getAllProjects(userId)
    return { success: true, data: projects }
  } catch (error: any) {
    console.error('Error fetching projects:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to fetch projects' })
  }
})
