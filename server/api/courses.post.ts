import { requireUser } from '../utils/auth'
import { createCourses } from '../db/courses'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    body.userId = requireUser(event).id // never trust a client-sent user id
    const { userId, courses } = body

    if (!userId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'User ID is required'
      })
    }

    if (!courses || !Array.isArray(courses) || courses.length === 0) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Courses array is required'
      })
    }

    const insertedCourses = await createCourses(userId, courses)

    return {
      success: true,
      message: `Successfully added ${insertedCourses.length} course(s)`,
      courses: insertedCourses
    }
  } catch (error: any) {
    console.error('Error adding courses:', error)
    
    if (error.statusCode) {
      throw error
    }
    
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to add courses'
    })
  }
})
