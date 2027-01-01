import { requireUser } from '../../utils/auth'
import { defineEventHandler, getQuery, createError } from 'h3'
import { removeProfilePhoto } from '../../db/profile'
import { ProfileModel } from '../../db/models'

export default defineEventHandler(async (event) => {
  try {
    const userId = requireUser(event).id
    if (!userId) {
      throw createError({ statusCode: 400, statusMessage: 'User ID is required' })
    }
    const profile = await ProfileModel.findByUserId(userId)
    if (!profile) {
      throw createError({ statusCode: 404, statusMessage: 'Profile not found' })
    }
    await removeProfilePhoto(profile.id)
    return { success: true }
  } catch (error: any) {
    console.error('Error removing profile photo:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to remove profile photo' })
  }
})
