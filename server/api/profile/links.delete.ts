import { requireOwnership } from '../../utils/auth'
import { defineEventHandler, getQuery, createError } from 'h3'
import { removeProfileLink } from '../../db/profile'

export default defineEventHandler(async (event) => {
  await requireOwnership(event, 'profile_links', getQuery(event).id)
  try {
    const linkId = Number(getQuery(event).id)
    if (!linkId) {
      throw createError({ statusCode: 400, statusMessage: 'Link ID is required' })
    }
    await removeProfileLink(linkId)
    return { success: true }
  } catch (error: any) {
    console.error('Error removing profile link:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to remove link' })
  }
})
