import { requireUser } from '../utils/auth'
import { getColors } from '../db/colors'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    query.userId = String(requireUser(event).id) // never trust a client-sent user id
    const userId = query.userId ? parseInt(query.userId as string) : undefined

    const colors = await getColors(userId)

    return {
      success: true,
      data: colors
    }
  } catch (error: any) {
    console.error('Error fetching colors:', error)
    throw createError({
      statusCode: 500,
      statusMessage: error.message || 'Failed to fetch colors'
    })
  }
})
