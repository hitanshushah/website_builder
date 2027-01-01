import { requireUser } from '../utils/auth'
import { defineEventHandler, readBody, createError } from 'h3'
import { updateProfile } from '../db/profile'
import { ProfileModel } from '../db/models'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    body.userId = requireUser(event).id // never trust a client-sent user id
    const { userId, name, designation, bio, street, city, province, country, photoUrl, links = [], documents = [] } = body

    if (!userId) {
      throw createError({ statusCode: 401, statusMessage: 'User not authenticated' })
    }

    const profile = await ProfileModel.findByUserId(userId)
    if (!profile) {
      throw createError({ statusCode: 404, statusMessage: 'Profile not found' })
    }

    await updateProfile({
      profileId: profile.id,
      name,
      designation,
      bio,
      street,
      city,
      province,
      country,
      photoUrl,
      links,
      documents,
    })

    return { success: true }
  } catch (error: any) {
    console.error('Error updating profile:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to update profile' })
  }
})
