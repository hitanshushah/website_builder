import type { PreviewSettingsInput, ProjectAsset, ProjectSettings } from '~/types'

export function getStatusName(key?: string): string {
  const map: Record<string, string> = {
    planning: 'Planning', inprogress: 'In Progress', finished: 'Finished',
    onhold: 'On Hold', cancelled: 'Cancelled', notstarted: 'Not Started',
  }
  return key ? (map[key] || key) : 'Unknown'
}

export function getStatusColor(key?: string): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  switch (key) {
    case 'finished': return 'success'
    case 'inprogress': return 'info'
    case 'planning': return 'warning'
    case 'onhold': return 'warning'
    case 'cancelled': return 'error'
    default: return 'neutral'
  }
}

export function formatDate(value?: string): string {
  if (!value) return 'Present'
  const d = new Date(value)
  return isNaN(d.getTime()) ? value : d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

// Board behaviour: show only the dates that exist. Named apart from useTemplateData's
// formatDateRange so Nuxt auto-imports don't shadow one with the other.
export function formatProjectDates(start?: string, end?: string): string {
  return [start, end].filter(Boolean).map((d) => formatDate(d)).join(' - ')
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let size = bytes
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++ }
  return `${size.toFixed(1)} ${units[i]}`
}

export function isPreviewable(asset: ProjectAsset): boolean {
  return asset.type === 'images' || asset.type === 'videos'
}

export function getLinkIcon(type: string): string {
  switch (type) {
    case 'github': return 'i-lucide-github'
    case 'linkedin': return 'i-lucide-linkedin'
    default: return 'i-heroicons-globe-alt'
  }
}

// Mirrors server/db/projects.ts determineAssetType so the multipart upload
// response (which carries a MIME type, not an asset type key) is translated to
// the key the projects API expects on `assets[].type`.
export function getAssetTypeKey(mimeType?: string, filename = ''): string {
  const mime = mimeType || ''
  const ext = (filename.split('.').pop() || '').toLowerCase()
  if (['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp'].includes(ext) || mime.startsWith('image/')) return 'images'
  if (['mp4', 'avi', 'mov'].includes(ext) || mime.startsWith('video/')) return 'videos'
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt'].includes(ext)) return 'documents'
  return 'others'
}

// The API reads settings in snake_case (project_settings row) but writes them in
// camelCase — this normalises a read row into the write/UI shape.
export function toPreviewSettings(settings?: ProjectSettings | null): PreviewSettingsInput {
  return {
    showDescription: settings?.show_description ?? true,
    showCategory: settings?.show_category ?? true,
    showStatus: settings?.show_status ?? true,
    showDates: settings?.show_dates ?? true,
    showTags: settings?.show_tags ?? true,
    showTechnologies: settings?.show_technologies ?? true,
    showLinks: settings?.show_links ?? true,
    showAssets: settings?.show_assets ?? true,
  }
}
