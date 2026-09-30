<template>
  <div class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 overflow-y-auto">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-2xl p-6 my-8 mx-4">
      <UForm :schema="schema" :state="state" @submit="onSubmit" @keydown.enter.prevent="" class="space-y-5">
        <!-- Header -->
        <div class="mb-2">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Edit Profile</h3>
          <p class="text-sm text-gray-600 dark:text-gray-400">This information appears on your website</p>
        </div>

        <!-- Photo -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Photo</h4>
          <div class="flex items-center gap-4">
            <UAvatar v-if="photoUrl" :src="photoUrl" size="3xl" rounded class="w-[120px] h-[120px]" />
            <div v-else class="w-[120px] h-[120px] rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <UIcon name="i-heroicons-user" class="text-4xl text-gray-400" />
            </div>
            <div class="flex flex-col gap-2">
              <UFileUpload v-model="photoFile" :accept="IMAGE_ACCEPT" class="w-56">
                <template #default="{ open }">
                  <UButton color="neutral" variant="outline" icon="i-heroicons-arrow-up-tray" :loading="uploadingPhoto" @click="open">
                    {{ photoUrl ? 'Change Photo' : 'Upload Photo' }}
                  </UButton>
                </template>
              </UFileUpload>
              <UButton v-if="photoUrl" color="error" variant="ghost" icon="i-heroicons-trash" :disabled="removingPhoto" @click="removePhoto">
                Remove Photo
              </UButton>
            </div>
          </div>
        </section>

        <!-- Personal -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Personal</h4>
          <UFormField name="name" label="Full Name" required>
            <UInput v-model="state.name" placeholder="Your full name" class="w-full" />
          </UFormField>
          <UFormField name="designation" label="Designation">
            <UInput v-model="state.designation" placeholder="e.g. Full Stack Developer" class="w-full" />
          </UFormField>
          <UFormField name="bio" label="Bio">
            <UTextarea v-model="state.bio" :rows="4" :maxlength="1000" placeholder="Tell visitors about yourself" class="w-full" />
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">{{ (state.bio || '').length }}/1000</p>
          </UFormField>
        </section>

        <!-- Address -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Address</h4>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <UFormField name="street" label="Street">
              <UInput v-model="state.street" placeholder="Street address" class="w-full" />
            </UFormField>
            <UFormField name="city" label="City">
              <UInput v-model="state.city" placeholder="City" class="w-full" />
            </UFormField>
            <UFormField name="province" label="Province / State">
              <UInput v-model="state.province" placeholder="Province or state" class="w-full" />
            </UFormField>
            <UFormField name="country" label="Country">
              <UInput v-model="state.country" placeholder="Country" class="w-full" />
            </UFormField>
          </div>
        </section>

        <!-- Links -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Links</h4>
          <div class="flex flex-wrap gap-2">
            <UButton label="LinkedIn" size="sm" variant="outline" icon="i-lucide-linkedin" @click="quickAddLink('LinkedIn')" />
            <UButton label="GitHub" size="sm" variant="outline" icon="i-lucide-github" @click="quickAddLink('GitHub')" />
            <UButton label="Portfolio" size="sm" variant="outline" icon="i-heroicons-globe-alt" @click="quickAddLink('Portfolio')" />
          </div>
          <div class="flex flex-col md:flex-row gap-2">
            <UInput v-model="linkDraft.title" placeholder="Link title" class="md:w-48" />
            <UInput v-model="linkDraft.url" placeholder="https://..." class="flex-1" @keyup.enter="addLink" />
            <UButton label="Add Link" size="sm" variant="outline" :disabled="!linkDraft.title.trim() || !linkDraft.url.trim()" @click="addLink" />
          </div>
          <p v-if="linkError" class="text-xs text-red-600">{{ linkError }}</p>
          <div v-if="links.length" class="flex flex-wrap gap-1">
            <UBadge v-for="(link, index) in links" :key="link.url + index" color="primary" variant="subtle" class="cursor-pointer" @click="removeLink(index)">
              {{ link.title }} &times;
            </UBadge>
          </div>
          <p class="text-xs text-gray-500 dark:text-gray-400">Link changes are saved when you save the profile.</p>
        </section>

        <!-- Documents -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Documents</h4>

          <div v-if="existingDocuments.length" class="space-y-2">
            <div
              v-for="document in existingDocuments"
              :key="document.id"
              class="flex items-center gap-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-1.5"
            >
              <UIcon name="i-heroicons-document-text" class="text-gray-400" />
              <span class="text-sm text-gray-700 dark:text-gray-300 max-w-48 truncate">{{ document.display_name }}</span>
              <UButton icon="i-heroicons-arrow-down-tray" size="xs" variant="ghost" @click="downloadDocument(document.url, document.display_name)" />
              <UButton icon="i-heroicons-x-mark" size="xs" variant="ghost" color="error" :disabled="deletingDocumentId === document.id" @click="deleteDocument(document)" />
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div class="border border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-3">
              <p class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Resume / CV</p>
              <UFileUpload v-model="resumeFile" :accept="DOCUMENT_ACCEPT" class="min-h-24">
                <template #default="{ open }">
                  <UButton size="xs" variant="outline" icon="i-heroicons-arrow-up-tray" class="w-full justify-center" @click="open">
                    {{ resumeFile ? resumeFile.name : 'Choose file' }}
                  </UButton>
                </template>
              </UFileUpload>
            </div>
            <div class="border border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-3">
              <p class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Cover Letter</p>
              <UFileUpload v-model="coverLetterFile" :accept="DOCUMENT_ACCEPT" class="min-h-24">
                <template #default="{ open }">
                  <UButton size="xs" variant="outline" icon="i-heroicons-arrow-up-tray" class="w-full justify-center" @click="open">
                    {{ coverLetterFile ? coverLetterFile.name : 'Choose file' }}
                  </UButton>
                </template>
              </UFileUpload>
            </div>
            <div class="border border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-3">
              <p class="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Other Documents</p>
              <UFileUpload v-model="otherDocuments" multiple :accept="DOCUMENT_ACCEPT" class="min-h-24">
                <template #default="{ open }">
                  <UButton size="xs" variant="outline" icon="i-heroicons-arrow-up-tray" class="w-full justify-center" @click="open">
                    {{ otherDocuments.length ? `${otherDocuments.length} file(s)` : 'Choose files' }}
                  </UButton>
                </template>
              </UFileUpload>
            </div>
          </div>
        </section>

        <!-- Error Message -->
        <div v-if="error" class="text-red-600 text-sm bg-red-50 dark:bg-red-900/20 p-3 rounded-lg">
          {{ error }}
        </div>

        <!-- Buttons -->
        <div class="flex justify-end space-x-2">
          <UButton type="button" color="neutral" @click="emit('close')" :disabled="loading">Cancel</UButton>
          <UButton type="submit" color="primary" :loading="loading" :disabled="loading">
            {{ loading ? 'Saving...' : 'Save Profile' }}
          </UButton>
        </div>
      </UForm>
    </div>
  </div>
</template>

<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { reactive, ref, watch } from 'vue'
import { useUserStore } from '../../../stores/user'
import type { ProjectLinkInput, UserProfile } from '~/types'

// Keep in sync with getLimits('profile-photo') / getLimits('profile-document')
// in server/utils/uploadRules.ts (mime types mapped to extensions).
const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.gif'
const DOCUMENT_ACCEPT = '.jpg,.jpeg,.png,.gif,.webp,.svg,.mp4,.avi,.mov,.pdf,.doc,.docx,.txt'

const props = defineProps<{ profile?: UserProfile | null }>()

const schema = z.object({
  name: z.string().min(1, 'Full name is required'),
  designation: z.string().optional(),
  bio: z.string().max(1000, 'Bio must be 1000 characters or fewer').optional(),
  street: z.string().optional(),
  city: z.string().optional(),
  province: z.string().optional(),
  country: z.string().optional(),
})

type Schema = z.output<typeof schema>

const emit = defineEmits<{
  (e: 'updated', profile: UserProfile): void
  (e: 'close'): void
}>()

const userStore = useUserStore()
const toast = useToast()
const loading = ref(false)
const error = ref('')

const state = reactive<Schema>({
  name: props.profile?.name || '',
  designation: props.profile?.designation || '',
  bio: props.profile?.bio || '',
  street: props.profile?.street || '',
  city: props.profile?.city || '',
  province: props.profile?.province || '',
  country: props.profile?.country || '',
})

const photoUrl = ref(props.profile?.profile_photo_url || '')
const photoFile = ref<File | null>(null)
const uploadingPhoto = ref(false)
const removingPhoto = ref(false)

const links = ref<ProjectLinkInput[]>((props.profile?.links || []).map((link) => ({ title: link.title, url: link.url })))
const linkDraft = reactive({ title: '', url: '' })
const linkError = ref('')

const existingDocuments = ref([...(props.profile?.documents || [])])
const deletingDocumentId = ref<number | null>(null)
const resumeFile = ref<File | null>(null)
const coverLetterFile = ref<File | null>(null)
const otherDocuments = ref<File[]>([])

const normalizeUrl = (url: string) => {
  const trimmed = url.trim()
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

const isValidUrl = (url: string) => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

const quickAddLink = (title: string) => { linkDraft.title = title }

const addLink = () => {
  const title = linkDraft.title.trim()
  const url = normalizeUrl(linkDraft.url)
  if (!title || !url) return
  if (!isValidUrl(url)) {
    linkError.value = 'Enter a valid URL'
    return
  }
  linkError.value = ''
  links.value.push({ title, url })
  linkDraft.title = ''
  linkDraft.url = ''
}

const removeLink = (index: number) => { links.value.splice(index, 1) }

const uploadFile = async (file: File, fileType: 'profile-photo' | 'profile-document') => {
  const form = new FormData()
  form.append('file', file)
  form.append('username', userStore.user?.username || '')
  form.append('fileType', fileType)
  const response = await $fetch<{ url: string }>('/api/upload', { method: 'POST', body: form })
  return response.url
}

watch(photoFile, async (file) => {
  if (!file) return
  uploadingPhoto.value = true
  error.value = ''
  try {
    photoUrl.value = await uploadFile(file, 'profile-photo')
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Failed to upload photo'
  } finally {
    uploadingPhoto.value = false
    photoFile.value = null
  }
})

const removePhoto = async () => {
  const userId = userStore.user?.id
  if (!userId) return
  removingPhoto.value = true
  try {
    await $fetch('/api/profile/photo', { method: 'DELETE', query: { userId } })
    photoUrl.value = ''
    toast.add({ title: 'Photo removed', color: 'success' })
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Failed to remove photo'
  } finally {
    removingPhoto.value = false
  }
}

const deleteDocument = async (document: { id: number }) => {
  deletingDocumentId.value = document.id
  try {
    await $fetch('/api/profile/assets', { method: 'DELETE', query: { id: document.id } })
    existingDocuments.value = existingDocuments.value.filter((item) => item.id !== document.id)
    toast.add({ title: 'Document removed', color: 'success' })
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Failed to remove document'
  } finally {
    deletingDocumentId.value = null
  }
}

const downloadDocument = (url: string, filename: string) => {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.target = '_blank'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

const toDocument = (file: File, url: string, displayName: string) => ({
  url,
  display_name: displayName || file.name,
  size: file.size,
  mime_type: file.type,
  // The profile read query only returns assets whose asset type is 'documents',
  // so every profile document must be stored under that key.
  type: 'documents',
})

async function onSubmit(_event: FormSubmitEvent<Schema>) {
  loading.value = true
  error.value = ''
  try {
    const userId = userStore.user?.id
    if (!userId) throw new Error('User not authenticated')

    const queued: { file: File; displayName: string }[] = []
    if (resumeFile.value) queued.push({ file: resumeFile.value, displayName: 'Resume' })
    if (coverLetterFile.value) queued.push({ file: coverLetterFile.value, displayName: 'Cover Letter' })
    for (const file of otherDocuments.value) queued.push({ file, displayName: file.name })

    const uploadedDocuments = await Promise.all(queued.map(async ({ file, displayName }) => {
      const url = await uploadFile(file, 'profile-document')
      return toDocument(file, url, displayName)
    }))

    const keptDocuments = existingDocuments.value.map((document) => ({
      url: document.url,
      display_name: document.display_name,
      size: 0,
      mime_type: '',
      type: document.type || 'documents',
    }))

    await $fetch('/api/profile', {
      method: 'POST',
      body: {
        userId,
        name: state.name,
        designation: state.designation,
        bio: state.bio,
        street: state.street,
        city: state.city,
        province: state.province,
        country: state.country,
        photoUrl: photoUrl.value,
        links: links.value,
        documents: [...keptDocuments, ...uploadedDocuments],
      },
    })

    toast.add({ title: 'Profile updated', color: 'success' })

    const updated: UserProfile = {
      ...(props.profile as UserProfile),
      name: state.name,
      designation: state.designation,
      bio: state.bio,
      street: state.street,
      city: state.city,
      province: state.province,
      country: state.country,
      profile_photo_url: photoUrl.value,
      links: links.value,
      documents: [...existingDocuments.value, ...uploadedDocuments],
    }
    emit('updated', updated)
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Failed to update profile'
  } finally {
    loading.value = false
  }
}
</script>
