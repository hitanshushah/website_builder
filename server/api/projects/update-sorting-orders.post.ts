import { requireUser } from '../../utils/auth'
import { defineEventHandler, readBody, createError } from 'h3'
import { updateSortingOrders } from '../../db/projects'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    body.userId = requireUser(event).id // never trust a client-sent user id
    const { userId, projectIds } = body
    if (!userId || !Array.isArray(projectIds)) {
      throw createError({ statusCode: 400, statusMessage: 'User ID and project IDs are required' })
    }
    await updateSortingOrders(userId, projectIds)
    return { success: true }
  } catch (error: any) {
    console.error('Error updating sorting orders:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to update sorting order' })
  }
})
