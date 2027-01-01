import { useUserStore } from '../../stores/user'
import type { User } from '../types'
import { handleSubdomainAccess } from './subdomain.internal'

export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/logout') {
    return;
  }
  
  // Skip authentication for Stripe webhook endpoint
  if (to.path === '/api/stripe-webhook') {
    return;
  }
  
  if (!process.server) {
    return;
  }
  
  const event = useRequestEvent()
  if (!event) return

  const headers = useRequestHeaders()
  // Identity headers are only trusted on the Authentik-protected admin host;
  // on public hosts they come from the client and would allow impersonation.
  const { getTrustedIdentity } = await import('../../server/utils/auth')
  const identity = getTrustedIdentity(event)
  const username = identity?.username
  const name = identity?.name
  const email = identity?.email

  const config = useRuntimeConfig()
  const logoutUrl = (config.public.authentikLogoutUrl as string) || '/logout'

  if (!username || !email) {
    const result = await handleSubdomainAccess(event, headers, logoutUrl)
    
    if (result.shouldLogout) {
      return navigateTo(logoutUrl, { external: true })
    }
    
    if (result.show404) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Page Not Found',
        fatal: true
      })
    }
    
    if (to.path === '/') {
      return
    }
    
    throw createError({
      statusCode: 404,
      statusMessage: 'Page Not Found',
      fatal: true
    })
  }

  try {
    const { UserModel, ProfileModel } = await import('../../server/db/models')
    const { ensureUserTemplateExists } = await import('../../server/db/userPreferences')
    
    const userDb = await UserModel.firstOrCreate(username, email)
    let profile = await ProfileModel.findByUserId(userDb.id)
    if (!profile) {
      profile = await ProfileModel.create(userDb.id, name || username)
    }

    await ensureUserTemplateExists(userDb.id)

    const userStore = useUserStore()
    const user: User = {
      id: userDb.id,
      username,
      email,
      premium_plan_id: userDb.premium_plan_id || 1,
      is_lifetime_plan: userDb.is_lifetime_plan,
      is_super_admin: userDb.is_super_admin || false,
      created_at: userDb.created_at,
      updated_at: userDb.updated_at,
    }
    userStore.setUser(user)
  } catch (error) {
    console.error('Authentication middleware error:', error)
    return navigateTo(logoutUrl, { external: true })
  }
})
