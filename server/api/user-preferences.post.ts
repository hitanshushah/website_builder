import { requireUser } from '../utils/auth'
import { saveUserPreferences } from '../db/userPreferences'
import { validateTemplateAccess } from '../utils/planValidation'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    body.user_id = requireUser(event).id // never trust a client-sent user id
    const { user_id, template_id, color_id } = body

    if (!user_id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'User ID is required'
      })
    }

    if (!template_id || !color_id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Template ID and Color ID are required'
      })
    }

    const userId = parseInt(user_id)
    const templateId = parseInt(template_id)

    // Validate template access (checks if premium template requires Plus plan)
    const templateValidation = await validateTemplateAccess(templateId, userId)
    if (!templateValidation.isValid) {
      throw createError({
        statusCode: 403,
        statusMessage: templateValidation.message || 'Insufficient plan access for this template'
      })
    }

    const result = await saveUserPreferences({
      user_id: userId,
      template_id: templateId,
      color_id: parseInt(color_id)
    })

    return {
      success: true,
      message: 'User preferences saved successfully',
      data: result
    }
  } catch (error: any) {
    console.error('Error saving user preferences:', error)
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to save user preferences'
    })
  }
})
