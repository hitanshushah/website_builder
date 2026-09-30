const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
const VIDEO_TYPES = ['video/mp4', 'video/avi', 'video/mov', 'video/quicktime']
const DOC_TYPES = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
const PROJECT_EXTRA_TYPES = [
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'application/x-rar-compressed',
  'application/vnd.rar',
]

export interface UploadContext {
  allowedTypes: string[]
  maxSize: number
}

export function getLimits(fileType: string): UploadContext {
  switch (fileType) {
    case 'project-asset':
      return { allowedTypes: [...IMAGE_TYPES, ...VIDEO_TYPES, ...DOC_TYPES, ...PROJECT_EXTRA_TYPES], maxSize: 100 * 1024 * 1024 }
    case 'profile-document':
      return { allowedTypes: [...IMAGE_TYPES, 'image/svg+xml', ...VIDEO_TYPES, ...DOC_TYPES], maxSize: 10 * 1024 * 1024 }
    case 'profile-photo':
      return { allowedTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'], maxSize: 5 * 1024 * 1024 }
    default:
      // certificate | publication | image — existing behavior
      return { allowedTypes: [...IMAGE_TYPES, 'application/pdf'], maxSize: 10 * 1024 * 1024 }
  }
}

const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp']
const VIDEO_EXTS = ['mp4', 'avi', 'mov']
const DOC_EXTS = ['pdf', 'doc', 'docx', 'txt']

export function resolveFolder(fileType: string, mimeType: string, filename: string): string {
  if (fileType === 'profile-photo') return 'profile'
  if (fileType === 'certificate' || fileType === 'publication' || fileType === 'profile-document') return 'documents'
  if (fileType !== 'project-asset') return 'images'

  const ext = (filename.split('.').pop() || '').toLowerCase()
  if (IMAGE_EXTS.includes(ext) || mimeType.startsWith('image/')) return 'images'
  if (VIDEO_EXTS.includes(ext) || mimeType.startsWith('video/')) return 'videos'
  if (DOC_EXTS.includes(ext) || mimeType === 'application/pdf' || mimeType.includes('document')) return 'documents'
  return 'others'
}
