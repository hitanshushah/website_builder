import { getUserProfileId, requireOwnership, requireUser } from '../utils/auth'
import { createSkill } from '../db/skills'

export default defineEventHandler(async (event) => {
  // Skill always goes on the caller's own profile, under one of their own categories.
  const user = requireUser(event)
  const incoming = await readBody(event)
  incoming.profile_id = await getUserProfileId(user.id)
  if (incoming.category_id) await requireOwnership(event, 'skill_categories', incoming.category_id)
  try {
    const body = incoming
    const { profile_id, name, category_id, proficiency_level, description } = body

    if (!profile_id || !name) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Profile ID and skill name are required'
      })
    }

    const skill = await createSkill({
      profile_id,
      name,
      category_id,
      proficiency_level,
      description
    })

    return {
      success: true,
      data: skill
    }
  } catch (error: any) {
    console.error('Error creating skill:', error)
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to create skill'
    })
  }
})
