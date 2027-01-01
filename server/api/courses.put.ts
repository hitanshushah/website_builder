import { requireOwnership } from '../utils/auth'
import { updateCourse } from '../db/courses'

export default defineEventHandler(async (event) => {
  await requireOwnership(event, 'courses', (await readBody(event))?.id)
  try {
    const body = await readBody(event)
    const { 
      id,
      name, 
      description, 
      start_date, 
      end_date, 
      institute_name, 
      certificate_pdf 
    } = body

    if (!id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Course ID is required'
      })
    }

    if (!name || !name.trim()) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Course name is required'
      })
    }

    const updatedCourse = await updateCourse(id, {
      name: name.trim(),
      description: description?.trim() || null,
      start_date: start_date || null,
      end_date: end_date || null,
      institute_name: institute_name?.trim() || null,
      certificate_pdf: certificate_pdf || null
    })

    return {
      success: true,
      message: 'Course updated successfully',
      course: updatedCourse
    }
  } catch (error: any) {
    console.error('Error updating course:', error)
    
    if (error.statusCode) {
      throw error
    }
    
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to update course'
    })
  }
})
