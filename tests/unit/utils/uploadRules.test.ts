import { describe, it, expect } from 'vitest'
import { resolveFolder, getLimits } from '../../../server/utils/uploadRules'

describe('resolveFolder', () => {
  it('routes project image/video/doc/other to their folders', () => {
    expect(resolveFolder('project-asset', 'image/png', 'x.png')).toBe('images')
    expect(resolveFolder('project-asset', 'video/mp4', 'x.mp4')).toBe('videos')
    expect(resolveFolder('project-asset', 'application/pdf', 'x.pdf')).toBe('documents')
    expect(resolveFolder('project-asset', 'application/zip', 'x.zip')).toBe('others')
    expect(resolveFolder('project-asset', 'video/quicktime', 'x.mov')).toBe('videos')
  })
  it('routes profile photo and documents', () => {
    expect(resolveFolder('profile-photo', 'image/png', 'x.png')).toBe('images')
    expect(resolveFolder('profile-document', 'application/pdf', 'x.pdf')).toBe('documents')
    expect(resolveFolder('certificate', 'application/pdf', 'x.pdf')).toBe('documents')
  })
  it('falls back to mime type when extension is unknown', () => {
    expect(resolveFolder('project-asset', 'image/png', 'x.xyz')).toBe('images')
    expect(resolveFolder('project-asset', 'video/quicktime', 'x.xyz')).toBe('videos')
    expect(resolveFolder('project-asset', 'application/pdf', 'x.xyz')).toBe('documents')
    expect(resolveFolder('project-asset', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'x.xyz')).toBe('documents')
    // msword has no 'document' substring — falls through to others per rule
    expect(resolveFolder('project-asset', 'application/msword', 'x.xyz')).toBe('others')
    expect(resolveFolder('project-asset', 'application/octet-stream', 'x.xyz')).toBe('others')
  })
  it('routes unknown contexts to images', () => {
    expect(resolveFolder('image', 'image/png', 'x.png')).toBe('images')
    expect(resolveFolder('publication', 'application/pdf', 'x.pdf')).toBe('documents')
  })
})

describe('getLimits', () => {
  it('gives per-context allowed types and sizes', () => {
    const project = getLimits('project-asset')
    expect(project.maxSize).toBe(100 * 1024 * 1024)
    expect(project.allowedTypes).toContain('application/pdf')
    expect(project.allowedTypes).toContain('video/mp4')
    const photo = getLimits('profile-photo')
    expect(photo.maxSize).toBe(5 * 1024 * 1024)
    const doc = getLimits('profile-document')
    expect(doc.maxSize).toBe(10 * 1024 * 1024)
  })
  it('flattens profile-document allowed types (no nested arrays)', () => {
    const doc = getLimits('profile-document')
    expect(doc.allowedTypes.every((t) => typeof t === 'string')).toBe(true)
    expect(doc.allowedTypes).toContain('image/svg+xml')
    expect(doc.allowedTypes).toContain('video/mp4')
  })
  it('accepts image/svg+xml for project-asset (svg is image/*)', () => {
    const project = getLimits('project-asset')
    expect(project.allowedTypes).toContain('image/svg+xml')
  })
  it('rejects text/plain for project-asset but keeps it for profile-document', () => {
    expect(getLimits('project-asset').allowedTypes).not.toContain('text/plain')
    expect(getLimits('profile-document').allowedTypes).toContain('text/plain')
    expect(getLimits('profile-document').allowedTypes).toContain('image/svg+xml')
  })
  it('falls back to image+pdf limits for unknown contexts', () => {
    const fallback = getLimits('certificate')
    expect(fallback.maxSize).toBe(10 * 1024 * 1024)
    expect(fallback.allowedTypes).toContain('image/jpeg')
    expect(fallback.allowedTypes).toContain('application/pdf')
    expect(getLimits('publication')).toEqual(fallback)
  })
})
