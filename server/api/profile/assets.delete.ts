import { requireOwnership } from '../../utils/auth'
import { defineEventHandler, getQuery, createError } from 'h3'
import { removeProfileAsset } from '../../db/profile'

export default defineEventHandler(async (event) => {
  await requireOwnership(event, 'profile_assets', getQuery(event).id)
  try {
    const assetId = Number(getQuery(event).id)
    if (!assetId) {
      throw createError({ statusCode: 400, statusMessage: 'Asset ID is required' })
    }
    await removeProfileAsset(assetId)
    return { success: true }
  } catch (error: any) {
    console.error('Error removing profile asset:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: error.message || 'Failed to remove asset' })
  }
})
