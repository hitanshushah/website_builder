import { requireUser } from '../utils/auth'
import { getAccessToken } from '../db/accessToken'

export default defineEventHandler(async (event) => {
  try {
    const userId = String(requireUser(event).id)

    if (!userId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'User ID is required'
      })
    }

    const data = await getAccessToken(parseInt(userId as string))

    return data
  } catch (err) {
    console.error('Error fetching access token:', err)
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to fetch access token'
    })
  }
})

