import { requireUser } from '../utils/auth'
import { UserModel } from '../db/models'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    query.userId = String(requireUser(event).id) // never trust a client-sent user id
    const userId = query.userId ? parseInt(query.userId as string) : null

    if (userId) {
      const user = await UserModel.findById(userId)
      return user ? [user] : []
    }

    const users = await UserModel.getAllUsers()
    return users
  } catch (err) {
    console.error('Error fetching users:', err)
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to fetch users'
    })
  }
})