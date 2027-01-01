import { requireUser } from '../../utils/auth'
import { getAllPremiumPlans } from '../../db/premiumPlans'

export default defineEventHandler(async (event) => {
  // server/middleware/auth.ts already rejected non-super-admins for /api/admin/*
  requireUser(event)

  const plans = await getAllPremiumPlans()
  
  return {
    success: true,
    plans
  }
})
