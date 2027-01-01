import { requireOwnership } from '../utils/auth'
import { toggleHideOnWebsite } from '../db/courses'

export default defineEventHandler(async (event) => {
  await requireOwnership(event, 'courses', (await readBody(event))?.id)
  try {
    const { id } = await readBody(event)

    if (!id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Course ID is required'
      })
    }

    const course = await toggleHideOnWebsite(id)

    return {
      success: true,
      message: 'Course visibility toggled successfully',
      course
    }
  } catch (error: any) {
    console.error('Error toggling course visibility:', error)
    
    if (error.statusCode) {
      throw error
    }
    
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to toggle course visibility'
    })
  }
})
