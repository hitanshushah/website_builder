import { requireOwnership } from '../utils/auth'
import { deleteCourse } from '../db/courses'

export default defineEventHandler(async (event) => {
  await requireOwnership(event, 'courses', getQuery(event).id)
  try {
    const courseId = Number(getQuery(event).id)
    
    if (!courseId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Course ID is required'
      })
    }

    await deleteCourse(courseId)

    return {
      success: true,
      message: 'Course deleted successfully'
    }
  } catch (error: any) {
    console.error('Error deleting course:', error)
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to delete course'
    })
  }
})
