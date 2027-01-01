import { requireUser } from '../utils/auth'
import { updateContactDetails } from '../db/contactDetails'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    body.userId = requireUser(event).id // never trust a client-sent user id
    const { userId, phone_number, secondary_email, introduction } = body

    if (!userId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'User ID is required'
      })
    }

    const profile = await updateContactDetails(userId, {
      phone_number: phone_number || null,
      secondary_email: secondary_email || null,
      introduction: introduction || null
    })

    return {
      success: true,
      message: 'Contact details updated successfully',
      profile
    }
  } catch (error: any) {
    console.error('Error updating contact details:', error)
    
    if (error.statusCode) {
      throw error
    }
    
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to update contact details'
    })
  }
})

