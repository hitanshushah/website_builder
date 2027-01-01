<template>
  <div class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 overflow-y-auto">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-4xl p-6 my-8 mx-4">
      <UForm :schema="schema" :state="state" @submit="onSubmit" @keydown.enter.prevent="" class="space-y-5">
        <!-- Header -->
        <div class="mb-2">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Edit Project</h3>
          <p class="text-sm text-gray-600 dark:text-gray-400">{{ project.name }}</p>
        </div>

        <!-- Project Information -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Project Information</h4>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <UFormField name="name" label="Project Name" required>
              <UInput v-model="state.name" placeholder="Enter project name" class="w-full" />
            </UFormField>
            <UFormField name="categoryName" label="Category">
              <UInput v-model="state.categoryName" list="project-category-options" placeholder="e.g. Web App" class="w-full" />
              <datalist id="project-category-options">
                <option v-for="category in existingCategories" :key="category" :value="category" />
              </datalist>
            </UFormField>
          </div>
          <UFormField name="description" label="Description">
            <UTextarea v-model="state.description" :rows="3" placeholder="Short description of the project" class="w-full" />
          </UFormField>
        </section>

        <!-- Project Timeline -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Project Timeline</h4>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <UFormField name="startDate" label="Start Date">
              <UPopover>
                <UButton color="neutral" variant="subtle" icon="i-lucide-calendar" class="w-full justify-start">
                  {{ startDateValue ? df.format(startDateValue.toDate(getLocalTimeZone())) : 'Select start date' }}
                </UButton>
                <template #content>
                  <UCalendar v-model="startDateValue" class="p-2" />
                </template>
              </UPopover>
            </UFormField>

            <UFormField name="endDate" label="End Date">
              <UPopover>
                <UButton color="neutral" variant="subtle" icon="i-lucide-calendar" class="w-full justify-start">
                  {{ endDateValue ? df.format(endDateValue.toDate(getLocalTimeZone())) : 'Present' }}
                </UButton>
                <template #content>
                  <UCalendar v-model="endDateValue" class="p-2" :min-value="startDateValue || undefined" />
                </template>
              </UPopover>
            </UFormField>

            <UFormField name="statusKey" label="Current Status">
              <USelect v-model="state.statusKey" :items="statusOptions" placeholder="Select status" class="w-full" />
            </UFormField>
          </div>
        </section>

        <!-- Tags & Technologies -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Tags &amp; Technologies</h4>
          <UFormField label="Tags">
            <div class="space-y-2">
              <div class="flex gap-2">
                <UInput v-model="tagDraft" placeholder="Add a tag" class="flex-1" @keyup.enter="addTag" />
                <UButton label="Add" size="sm" variant="outline" :disabled="!tagDraft.trim()" @click="addTag" />
              </div>
              <div v-if="tags.length" class="flex flex-wrap gap-1">
                <UBadge v-for="tag in tags" :key="tag" color="neutral" variant="subtle" class="cursor-pointer" @click="removeTag(tag)">
                  {{ tag }} &times;
                </UBadge>
              </div>
            </div>
          </UFormField>
          <UFormField label="Technologies">
            <div class="space-y-2">
              <div class="flex gap-2">
                <UInput v-model="technologyDraft" placeholder="Add a technology" class="flex-1" @keyup.enter="addTechnology" />
                <UButton label="Add" size="sm" variant="outline" :disabled="!technologyDraft.trim()" @click="addTechnology" />
              </div>
              <div v-if="technologies.length" class="flex flex-wrap gap-1">
                <UBadge v-for="tech in technologies" :key="tech" color="info" variant="subtle" class="cursor-pointer" @click="removeTechnology(tech)">
                  {{ tech }} &times;
                </UBadge>
              </div>
            </div>
          </UFormField>
        </section>

        <!-- Links -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Links</h4>
          <div class="flex flex-wrap gap-2">
            <UButton label="Github URL" size="sm" variant="outline" icon="i-lucide-github" @click="quickAddLink('Github')" />
            <UButton label="Project Demo" size="sm" variant="outline" icon="i-heroicons-globe-alt" @click="quickAddLink('Project Demo')" />
          </div>
          <div class="flex flex-col md:flex-row gap-2">
            <UInput v-model="linkDraft.title" placeholder="Link title" class="md:w-56" />
            <UInput v-model="linkDraft.url" placeholder="https://..." class="flex-1" @keyup.enter="addLink" />
            <UButton label="Add Link" size="sm" variant="outline" :disabled="!linkDraft.title.trim() || !linkDraft.url.trim()" @click="addLink" />
          </div>
          <div v-if="links.length" class="flex flex-wrap gap-1">
            <UBadge v-for="(link, index) in links" :key="link.url + index" color="primary" variant="subtle" class="cursor-pointer" @click="removeLink(index)">
              {{ link.title }} &times;
            </UBadge>
          </div>
        </section>

        <!-- Assets -->
        <section class="space-y-3">
          <h4 class="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Assets</h4>
          <div v-if="existingAssets.length" class="flex flex-wrap gap-2">
            <div
              v-for="(asset, index) in existingAssets"
              :key="asset.url"
              class="flex items-center gap-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-1.5"
            >
              <UIcon :name="isPreviewable(asset) ? 'i-heroicons-photo' : 'i-heroicons-document'" class="text-gray-400" />
              <span class="text-sm text-gray-700 dark:text-gray-300 max-w-48 truncate">{{ asset.display_name }}</span>
              <UButton v-if="isPreviewable(asset)" icon="i-heroicons-eye" size="xs" variant="ghost" @click="openAssetPreview(asset.url, asset.type === 'videos')" />
              <UButton icon="i-heroicons-x-mark" size="xs" variant="ghost" color="error" @click="removeExistingAsset(index)" />
            </div>
          </div>
          <UFileUpload v-model="assets" multiple :accept="ASSET_ACCEPT" class="min-h-32">
            <template #files="{ files: selected, removeFile }">
              <div class="flex flex-wrap gap-2">
                <div
                  v-for="(file, index) in selected"
                  :key="file.name + index"
                  class="flex items-center gap-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-1.5"
                >
                  <UIcon :name="file.type.startsWith('image/') || file.type.startsWith('video/') ? 'i-heroicons-photo' : 'i-heroicons-document'" class="text-gray-400" />
                  <span class="text-sm text-gray-700 dark:text-gray-300 max-w-48 truncate">{{ file.name }}</span>
                  <span class="text-xs text-gray-500 dark:text-gray-400">{{ formatFileSize(file.size) }}</span>
                  <UButton
                    v-if="file.type.startsWith('image/') || file.type.startsWith('video/')"
                    icon="i-heroicons-eye"
                    size="xs"
                    variant="ghost"
                    @click="openFilePreview(file)"
                  />
                  <UButton icon="i-heroicons-x-mark" size="xs" variant="ghost" color="error" @click="removeFile(index)" />
                </div>
              </div>
            </template>
          </UFileUpload>
          <p class="text-xs text-gray-500 dark:text-gray-400">Removed assets are deleted when you save. Max 100MB per file.</p>
        </section>

        <!-- Error Message -->
        <div v-if="error" class="text-red-600 text-sm bg-red-50 dark:bg-red-900/20 p-3 rounded-lg">
          {{ error }}
        </div>

        <!-- Buttons -->
        <div class="flex justify-end space-x-2">
          <UButton type="button" color="neutral" @click="emit('close')" :disabled="loading">Cancel</UButton>
          <UButton type="submit" color="primary" :loading="loading" :disabled="loading">
            {{ loading ? 'Saving...' : 'Save Changes' }}
          </UButton>
        </div>
      </UForm>
    </div>

    <!-- Asset preview -->
    <div v-if="preview" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" @click="closePreview">
      <video v-if="preview.isVideo" :src="preview.url" controls class="max-h-[80vh] max-w-full rounded-lg" @click.stop />
      <img v-else :src="preview.url" class="max-h-[80vh] max-w-full rounded-lg" @click.stop />
    </div>
  </div>
</template>

<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { CalendarDate, DateFormatter, getLocalTimeZone } from '@internationalized/date'
import { reactive, ref, onMounted, onBeforeUnmount, shallowRef, watch } from 'vue'
import { useUserStore } from '../../../stores/user'
import { formatFileSize, getAssetTypeKey, isPreviewable, toPreviewSettings } from '~/composables/useProjectDisplay'
import type { PreviewSettingsInput, Project, ProjectAsset, ProjectAssetInput, ProjectLinkInput, Status } from '~/types'

const ASSET_ACCEPT = '.jpg,.jpeg,.png,.gif,.svg,.webp,.mp4,.avi,.mov,.pdf,.doc,.docx,.xls,.xlsx,.zip,.rar'

const props = withDefaults(defineProps<{ project: Project; existingCategories?: string[] }>(), { existingCategories: () => [] })

const schema = z.object({
  name: z.string().min(1, 'Project name is required'),
  description: z.string().optional(),
  categoryName: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  statusKey: z.string().optional(),
})

type Schema = z.output<typeof schema>

const emit = defineEmits<{
  (e: 'updated', project: Project): void
  (e: 'close'): void
}>()

const userStore = useUserStore()
const loading = ref(false)
const error = ref('')
const toast = useToast()

const toCalendarDate = (value?: string): CalendarDate | null => {
  if (!value) return null
  const date = new Date(value)
  if (isNaN(date.getTime())) return null
  return new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

const state = reactive<Schema>({
  name: props.project.name,
  description: props.project.description || '',
  categoryName: props.project.category || '',
  startDate: props.project.start_date || '',
  endDate: props.project.end_date || '',
  statusKey: props.project.status || '',
})

const tags = ref<string[]>([...(props.project.tags || [])])
const technologies = ref<string[]>([...(props.project.technologies || [])])
const links = ref<ProjectLinkInput[]>((props.project.links || []).map((link) => ({ title: link.title, url: link.url })))
const assets = ref<File[]>([])
const existingAssets = ref<ProjectAsset[]>([...(props.project.assets || [])])
const settings = ref<PreviewSettingsInput>(toPreviewSettings(props.project.settings))

const tagDraft = ref('')
const technologyDraft = ref('')
const linkDraft = reactive({ title: '', url: '' })

const df = new DateFormatter('en-US', { dateStyle: 'medium' })
const startDateValue = shallowRef<CalendarDate | null>(toCalendarDate(props.project.start_date))
const endDateValue = shallowRef<CalendarDate | null>(toCalendarDate(props.project.end_date))

watch(startDateValue, (value) => { state.startDate = value ? value.toString() : '' })
watch(endDateValue, (value) => { state.endDate = value ? value.toString() : '' })

const statusOptions = ref<{ label: string; value: string }[]>([])

const fetchStatuses = async () => {
  try {
    const response = await $fetch<{ data?: Status[] }>('/api/statuses')
    const statuses = response?.data || []
    statusOptions.value = statuses.map((status) => ({ label: status.name, value: status.key }))
    if (statuses.length && !statuses.some((status) => status.key === state.statusKey)) {
      state.statusKey = ''
    }
  } catch (err) {
    console.error('Error fetching statuses:', err)
  }
}

const addTag = () => {
  const value = tagDraft.value.trim()
  if (value && !tags.value.includes(value)) tags.value.push(value)
  tagDraft.value = ''
}
const removeTag = (tag: string) => { tags.value = tags.value.filter((t) => t !== tag) }

const addTechnology = () => {
  const value = technologyDraft.value.trim()
  if (value && !technologies.value.includes(value)) technologies.value.push(value)
  technologyDraft.value = ''
}
const removeTechnology = (technology: string) => { technologies.value = technologies.value.filter((t) => t !== technology) }

const normalizeUrl = (url: string) => {
  const trimmed = url.trim()
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

const quickAddLink = (title: string) => { linkDraft.title = title }

const addLink = () => {
  const title = linkDraft.title.trim()
  const url = normalizeUrl(linkDraft.url)
  if (!title || !url) return
  links.value.push({ title, url })
  linkDraft.title = ''
  linkDraft.url = ''
}
const removeLink = (index: number) => { links.value.splice(index, 1) }

const removeExistingAsset = (index: number) => { existingAssets.value.splice(index, 1) }

const preview = ref<{ url: string; isVideo: boolean } | null>(null)

const openAssetPreview = (url: string, isVideo: boolean) => { preview.value = { url, isVideo } }
const openFilePreview = (file: File) => {
  preview.value = { url: URL.createObjectURL(file), isVideo: file.type.startsWith('video/') }
}
const closePreview = () => {
  if (preview.value && preview.value.url.startsWith('blob:')) URL.revokeObjectURL(preview.value.url)
  preview.value = null
}

const toAssetInput = (file: File, url: string): ProjectAssetInput => ({
  url,
  display_name: file.name,
  size: file.size,
  mime_type: file.type,
  type: getAssetTypeKey(file.type, file.name),
})

async function onSubmit(_event: FormSubmitEvent<Schema>) {
  loading.value = true
  error.value = ''
  try {
    const userId = userStore.user?.id
    if (!userId) throw new Error('User not authenticated')

    const uploaded = await Promise.all(assets.value.map(async (file) => {
      const form = new FormData()
      form.append('file', file)
      form.append('username', userStore.user!.username)
      form.append('fileType', 'project-asset')
      const res = await $fetch<{ url: string }>('/api/upload', { method: 'POST', body: form })
      return toAssetInput(file, res.url)
    }))

    const keptAssets: ProjectAssetInput[] = existingAssets.value.map((asset) => ({
      url: asset.url,
      display_name: asset.display_name,
      size: 0,
      mime_type: '',
      type: asset.type,
    }))

    const response = await $fetch<{ success: boolean; data: Project }>('/api/projects', {
      method: 'PUT',
      query: { id: props.project.id },
      body: {
        userId,
        name: state.name,
        description: state.description,
        categoryName: state.categoryName,
        startDate: state.startDate,
        endDate: state.endDate,
        statusKey: state.statusKey || null,
        tags: tags.value,
        technologies: technologies.value,
        links: links.value,
        assets: [...keptAssets, ...uploaded],
        settings: settings.value,
      },
    })

    toast.add({ title: 'Project updated', color: 'success' })
    emit('updated', response?.data || props.project)
  } catch (err: any) {
    error.value = err.data?.statusMessage || err.message || 'Failed to update project'
  } finally {
    loading.value = false
  }
}

// Escape closes the image preview first, then the form (not mid-save).
const onEscape = (e: KeyboardEvent) => {
  if (e.key !== 'Escape') return
  if (preview.value) closePreview()
  else if (!loading.value) emit('close')
}
onMounted(() => window.addEventListener('keydown', onEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))

onMounted(() => {
  fetchStatuses()
})
</script>
