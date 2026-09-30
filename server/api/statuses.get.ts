import { defineEventHandler, createError } from 'h3'
import { getActiveStatuses } from '../db/projects'

export default defineEventHandler(async () => {
  try {
    const statuses = await getActiveStatuses()
    return { success: true, data: statuses }
  } catch (error: any) {
    console.error('Error fetching statuses:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to fetch statuses' })
  }
})
