import { describe, it, expect } from 'vitest'
import {
  getStatusName,
  getStatusColor,
  formatDate,
  formatProjectDates,
  formatFileSize,
  isPreviewable,
  getLinkIcon,
  getAssetTypeKey,
  toPreviewSettings,
} from '../../../app/composables/useProjectDisplay'

describe('getStatusName', () => {
  it('maps known status keys to labels', () => {
    expect(getStatusName('planning')).toBe('Planning')
    expect(getStatusName('inprogress')).toBe('In Progress')
    expect(getStatusName('finished')).toBe('Finished')
    expect(getStatusName('onhold')).toBe('On Hold')
    expect(getStatusName('cancelled')).toBe('Cancelled')
    expect(getStatusName('notstarted')).toBe('Not Started')
  })

  it('falls back to the raw key for unknown keys', () => {
    expect(getStatusName('weird')).toBe('weird')
  })

  it('returns Unknown when the key is missing', () => {
    expect(getStatusName(undefined)).toBe('Unknown')
    expect(getStatusName('')).toBe('Unknown')
  })
})

describe('getStatusColor', () => {
  it('maps every known status key', () => {
    expect(getStatusColor('finished')).toBe('success')
    expect(getStatusColor('inprogress')).toBe('info')
    expect(getStatusColor('planning')).toBe('warning')
    expect(getStatusColor('onhold')).toBe('warning')
    expect(getStatusColor('cancelled')).toBe('error')
  })

  it('defaults to neutral for unknown or missing keys', () => {
    expect(getStatusColor('weird')).toBe('neutral')
    expect(getStatusColor(undefined)).toBe('neutral')
  })
})

describe('formatDate', () => {
  it('formats a valid date as month and year', () => {
    expect(formatDate('2026-01-15T12:00:00Z')).toBe('Jan 2026')
    expect(formatDate('2025-12-01T12:00:00Z')).toBe('Dec 2025')
  })

  it('treats a missing value as Present', () => {
    expect(formatDate(undefined)).toBe('Present')
    expect(formatDate('')).toBe('Present')
  })

  it('passes through unparseable values unchanged', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date')
  })
})

describe('formatProjectDates', () => {
  it('joins both ends of the range', () => {
    expect(formatProjectDates('2026-01-15T12:00:00Z', '2026-06-15T12:00:00Z')).toBe('Jan 2026 - Jun 2026')
  })

  it('shows only the dates that exist (board behaviour)', () => {
    expect(formatProjectDates('2026-01-15T12:00:00Z', undefined)).toBe('Jan 2026')
    expect(formatProjectDates(undefined, '2026-06-15T12:00:00Z')).toBe('Jun 2026')
    expect(formatProjectDates(undefined, undefined)).toBe('')
  })
})

describe('formatFileSize', () => {
  it('returns an empty string for zero and missing sizes', () => {
    expect(formatFileSize(0)).toBe('')
    expect(formatFileSize(undefined)).toBe('')
  })

  it('formats bytes, KB, MB and GB', () => {
    expect(formatFileSize(512)).toBe('512.0 B')
    expect(formatFileSize(1024)).toBe('1.0 KB')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
    expect(formatFileSize(1024 * 1024 * 1024)).toBe('1.0 GB')
  })

  it('stays in GB beyond the largest unit', () => {
    expect(formatFileSize(1024 * 1024 * 1024 * 2048)).toBe('2048.0 GB')
  })
})

describe('isPreviewable', () => {
  it('is true for images and videos', () => {
    expect(isPreviewable({ type: 'images' } as any)).toBe(true)
    expect(isPreviewable({ type: 'videos' } as any)).toBe(true)
  })

  it('is false for documents and other assets', () => {
    expect(isPreviewable({ type: 'documents' } as any)).toBe(false)
    expect(isPreviewable({ type: 'others' } as any)).toBe(false)
  })
})

describe('getLinkIcon', () => {
  it('maps github and linkedin to brand icons', () => {
    expect(getLinkIcon('github')).toBe('i-lucide-github')
    expect(getLinkIcon('linkedin')).toBe('i-lucide-linkedin')
  })

  it('falls back to a globe icon', () => {
    expect(getLinkIcon('liveurl')).toBe('i-heroicons-globe-alt')
    expect(getLinkIcon('portfolio')).toBe('i-heroicons-globe-alt')
    expect(getLinkIcon('')).toBe('i-heroicons-globe-alt')
  })
})

describe('getAssetTypeKey', () => {
  it('classifies images by mime type or extension', () => {
    expect(getAssetTypeKey('image/png', 'a.png')).toBe('images')
    expect(getAssetTypeKey('', 'photo.JPEG')).toBe('images')
  })

  it('classifies videos by mime type or extension', () => {
    expect(getAssetTypeKey('video/mp4', 'clip.mp4')).toBe('videos')
    expect(getAssetTypeKey('', 'clip.mov')).toBe('videos')
  })

  it('classifies documents by extension', () => {
    expect(getAssetTypeKey('application/pdf', 'resume.pdf')).toBe('documents')
    expect(getAssetTypeKey('', 'sheet.xlsx')).toBe('documents')
  })

  it('falls back to others', () => {
    expect(getAssetTypeKey('application/zip', 'archive.zip')).toBe('others')
    expect(getAssetTypeKey(undefined, '')).toBe('others')
  })
})

describe('toPreviewSettings', () => {
  it('defaults every flag to true when settings are missing', () => {
    const settings = toPreviewSettings(undefined)
    expect(Object.values(settings).every((value) => value === true)).toBe(true)
    expect(Object.keys(settings)).toHaveLength(8)
  })

  it('reads the snake_case flags returned by the API', () => {
    const settings = toPreviewSettings({
      id: 1,
      project_id: 2,
      user_id: 3,
      show_description: false,
      show_category: true,
      show_dates: false,
      show_tags: false,
      show_technologies: true,
      show_links: false,
      show_assets: true,
      show_status: false,
    } as any)

    expect(settings).toEqual({
      showDescription: false,
      showCategory: true,
      showStatus: false,
      showDates: false,
      showTags: false,
      showTechnologies: true,
      showLinks: false,
      showAssets: true,
    })
  })

  it('treats null settings as all-true defaults', () => {
    expect(toPreviewSettings(null).showAssets).toBe(true)
  })
})
