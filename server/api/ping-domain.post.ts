import { defineEventHandler, readBody } from 'h3'
import { checkDomain } from '../utils/pingDomain'
import { requireUser } from '../utils/auth'

export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const { domain, expectedHostname, userId } = await readBody(event)
  // Super admins verify other users' domains from /admin; everyone else only their own.
  const targetUserId = user.is_super_admin && userId ? Number(userId) : user.id
  return checkDomain({ domain, expectedHostname, userId: targetUserId })
})
