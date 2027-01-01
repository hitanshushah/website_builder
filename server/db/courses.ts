import { query } from './db'
import type { Course } from '../../app/types'

export async function createCourses(userId: number, courses: Omit<Course, 'id'>[]): Promise<Course[]> {
  // First, get the profile_id for the user
  const profileQuery = `
    SELECT p.id as profile_id 
    FROM profiles p 
    WHERE p.user_id = $1
  `
  const profileResult = await query<{ profile_id: number }>(profileQuery, [userId])
  
  if (profileResult.length === 0) {
    throw new Error('Profile not found for user')
  }

  const profileId = profileResult[0].profile_id

  // Insert courses
  const insertQuery = `
    INSERT INTO courses (
      profile_id, 
      name, 
      description, 
      start_date, 
      end_date, 
      institute_name, 
      certificate_pdf,
      hide_on_website
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, name, description, start_date, end_date, institute_name, certificate_pdf, hide_on_website
  `

  const insertedCourses: Course[] = []

  for (const course of courses) {
    const { name, description, start_date, end_date, institute_name, certificate_pdf, hide_on_website } = course

    if (!name || !name.trim()) {
      throw new Error('Course name is required')
    }

    const result = await query<Course>(insertQuery, [
      profileId,
      name.trim(),
      description?.trim() || null,
      start_date,
      end_date,
      institute_name?.trim() || null,
      certificate_pdf?.trim() || null,
      hide_on_website || false
    ])

    insertedCourses.push(result[0])
  }

  return insertedCourses
}

export async function updateCourse(courseId: number, courseData: Omit<Course, 'id'>): Promise<Course> {
  const sql = `
    UPDATE courses 
    SET name = $2, description = $3, start_date = $4, end_date = $5, institute_name = $6, certificate_pdf = $7, hide_on_website = $8, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING id, name, description, start_date, end_date, institute_name, certificate_pdf, hide_on_website
  `

  const { name, description, start_date, end_date, institute_name, certificate_pdf, hide_on_website } = courseData

  const result = await query<Course>(sql, [
    courseId,
    name,
    description,
    start_date,
    end_date,
    institute_name,
    certificate_pdf,
    hide_on_website
  ])

  if (result.length === 0) {
    throw new Error('Course not found or already deleted')
  }

  return result[0]
}

export async function deleteCourse(courseId: number): Promise<void> {
  // Soft delete by setting deleted_at timestamp
  const sql = `
    UPDATE courses 
    SET deleted_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING *
  `

  const result = await query(sql, [courseId])

  if (result.length === 0) {
    throw new Error('Course not found or already deleted')
  }
}

export async function toggleHideOnWebsite(courseId: number): Promise<Course> {
  const sql = `
    UPDATE courses 
    SET hide_on_website = NOT COALESCE(hide_on_website, false), updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING id, name, description, start_date, end_date, institute_name, certificate_pdf, hide_on_website
  `

  const result = await query<Course>(sql, [courseId])

  if (result.length === 0) {
    throw new Error('Course not found or already deleted')
  }

  return result[0]
}
