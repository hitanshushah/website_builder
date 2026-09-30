<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Manage Projects</h1>
        <p class="text-sm text-gray-600 dark:text-gray-400">Create, edit and control what appears on your website</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <UButton color="neutral" variant="outline" icon="i-lucide-external-link" @click="previewWebsite">Preview Website</UButton>
        <UButton
          v-if="activeTab === 'public' && publicProjects.length > 1"
          color="neutral"
          variant="outline"
          icon="i-heroicons-bars-3"
          @click="showReorder = true"
        >
          Reorder
        </UButton>
        <UButton color="primary" icon="i-heroicons-plus" @click="showForm = true">New Project</UButton>
      </div>
    </div>

    <!-- Filters -->
    <ProjectsSearchFilters v-model="filters" :statuses="statuses" :categories="allCategories" :technologies="allTechnologies" />

    <!-- Tabs -->
    <div class="flex gap-1 border-b border-gray-200 dark:border-gray-700">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="px-4 py-2 text-sm font-medium -mb-px border-b-2 cursor-pointer"
        :class="activeTab === tab.value
          ? 'border-primary text-primary'
          : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'"
        @click="activeTab = tab.value"
      >
        {{ tab.label }} ({{ tab.count }})
      </button>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <USkeleton v-for="n in 3" :key="n" class="h-48 w-full rounded-xl" />
    </div>

    <!-- Project grid -->
    <div v-else-if="activeProjects.length" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <ProjectCardAdmin
        v-for="project in activeProjects"
        :key="project.id"
        :project="project"
        @edit="editProject"
        @delete="deleteTarget = $event"
        @toggle="toggleVisibility"
        @settings="openPreviewSettings"
      />
    </div>

    <!-- Empty states -->
    <div v-else class="text-center py-16 text-gray-500 dark:text-gray-400">
      <UIcon name="i-heroicons-squares-2x2" class="text-4xl mb-3" />
      <p v-if="activeTab === 'public'">No public projects yet</p>
      <p v-else>No hidden projects</p>
      <UButton v-if="activeTab === 'public'" color="primary" class="mt-4" icon="i-heroicons-plus" @click="showForm = true">New Project</UButton>
    </div>

    <!-- Reorder dialog -->
    <ProjectReorderDialog
      v-if="showReorder"
      :projects="publicProjects"
      @save="saveOrder"
      @close="showReorder = false"
    />

    <!-- Delete confirmation -->
    <div v-if="deleteTarget" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-md p-6">
        <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Delete Project</h3>
        <p class="text-sm text-gray-600 dark:text-gray-400 mt-2">
          Are you sure you want to delete "{{ deleteTarget.name }}"? This action cannot be undone.
        </p>
        <div class="flex justify-end gap-3 mt-6">
          <UButton color="neutral" variant="outline" :disabled="deleting" @click="deleteTarget = null">Cancel</UButton>
          <UButton color="error" :loading="deleting" :disabled="deleting" @click="confirmDelete">Delete</UButton>
        </div>
      </div>
    </div>

    <!-- Preview settings -->
    <PreviewSettingsModal
      v-if="previewSettingsProject"
      v-model="previewSettingsDraft"
      @close="closePreviewSettings"
    />

    <!-- Create / edit forms -->
    <LazyFormsProjectsForm
      v-if="showForm"
      :existing-categories="allCategories"
      @save="handleProjectCreated"
      @close="showForm = false"
    />
    <LazyFormsProjectsEditForm
      v-if="editing"
      :project="editing"
      :existing-categories="allCategories"
      @updated="handleProjectUpdated"
      @close="editing = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { PreviewSettingsInput, Project, Status } from '~/types'
import { filterProjects, sortProjects } from '~/composables/useProjectFilters'
import { toPreviewSettings } from '~/composables/useProjectDisplay'
import { useUserStore } from '../../../stores/user'
import ProjectCardAdmin from '~/components/projects/ProjectCardAdmin.vue'
import ProjectsSearchFilters from '~/components/projects/ProjectsSearchFilters.vue'
import ProjectReorderDialog from '~/components/projects/ProjectReorderDialog.vue'
import PreviewSettingsModal from '~/components/modals/PreviewSettingsModal.vue'

const userStore = useUserStore()
const toast = useToast()

const projects = ref<Project[]>([])
const statuses = ref<Status[]>([])
const loading = ref(true)
const filters = ref({ search: '', categories: [] as string[], statuses: [] as string[], technologies: [] as string[], sortBy: 'created_at_desc' })
const activeTab = ref<'public' | 'hidden'>('public')

const publicProjects = computed(() => sortProjects(filterProjects(projects.value.filter((p) => !p.hide_on_website), filters.value), filters.value.sortBy))
const hiddenProjects = computed(() => sortProjects(filterProjects(projects.value.filter((p) => p.hide_on_website), filters.value), filters.value.sortBy))
const allCategories = computed(() => [...new Set(projects.value.map((p) => p.category).filter(Boolean) as string[])])
const allTechnologies = computed(() => [...new Set(projects.value.flatMap((p) => p.technologies || []))])

const activeProjects = computed(() => (activeTab.value === 'public' ? publicProjects.value : hiddenProjects.value))
const tabs = computed(() => [
  { value: 'public' as const, label: 'Public', count: publicProjects.value.length },
  { value: 'hidden' as const, label: 'Hidden', count: hiddenProjects.value.length },
])

const showForm = ref(false)
const editing = ref<Project | null>(null)
const showReorder = ref(false)
const deleteTarget = ref<Project | null>(null)
const deleting = ref(false)
const previewSettingsProject = ref<Project | null>(null)
const previewSettingsDraft = ref<PreviewSettingsInput>(toPreviewSettings(null))

const fetchData = async () => {
  loading.value = true
  try {
    const userId = userStore.user?.id
    if (!userId) return
    const [projRes, statusRes] = await Promise.all([
      $fetch('/api/projects', { query: { userId } }),
      $fetch('/api/statuses'),
    ])
    projects.value = (projRes as any)?.data || []
    statuses.value = (statusRes as any)?.data || []
  } catch (e: any) {
    toast.add({ title: 'Failed to load projects', description: e.data?.statusMessage || e.message, color: 'error' })
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)

const editProject = (project: Project) => { editing.value = project }

const toggleVisibility = async (project: Project) => {
  try {
    await $fetch('/api/projects.toggle', { method: 'POST', body: { id: project.id } })
    await fetchData()
  } catch (e: any) {
    toast.add({ title: 'Failed to toggle visibility', description: e.data?.statusMessage || e.message, color: 'error' })
  }
}

const confirmDelete = async () => {
  const project = deleteTarget.value
  if (!project) return
  deleting.value = true
  try {
    const userId = userStore.user?.id
    await $fetch('/api/projects', { method: 'DELETE', query: { id: project.id, userId } })
    toast.add({ title: 'Project deleted', color: 'success' })
    deleteTarget.value = null
    await fetchData()
  } catch (e: any) {
    toast.add({ title: 'Failed to delete project', description: e.data?.statusMessage || e.message, color: 'error' })
  } finally {
    deleting.value = false
  }
}

const saveOrder = async (ids: number[]) => {
  try {
    const userId = userStore.user?.id
    await $fetch('/api/projects/update-sorting-orders', { method: 'POST', body: { userId, projectIds: ids } })
    toast.add({ title: 'Order saved', color: 'success' })
    showReorder.value = false
    await fetchData()
  } catch (e: any) {
    toast.add({ title: 'Failed to save order', description: e.data?.statusMessage || e.message, color: 'error' })
    // Close like the success path — leaving the dialog open left both Cancel
    // and Save disabled, since the dialog's `saving` flag is never cleared.
    showReorder.value = false
  }
}

const toProjectPayload = (project: Project, settings: PreviewSettingsInput) => ({
  userId: userStore.user?.id,
  name: project.name,
  description: project.description || '',
  categoryName: project.category || '',
  startDate: project.start_date || null,
  endDate: project.end_date || null,
  statusKey: project.status || '',
  tags: project.tags || [],
  technologies: project.technologies || [],
  links: (project.links || []).map((link) => ({ title: link.title, url: link.url })),
  assets: (project.assets || []).map((asset) => ({
    url: asset.url,
    display_name: asset.display_name,
    size: 0,
    mime_type: '',
    type: asset.type,
  })),
  settings,
})

// Re-reads a single project from GET /api/projects so a settings-only PUT
// carries the server's current values instead of a stale in-memory copy.
const fetchProject = async (userId: number | undefined, projectId: number): Promise<Project | null> => {
  if (!userId) return null
  const res = await $fetch('/api/projects', { query: { userId } })
  const list = ((res as any)?.data || []) as Project[]
  return list.find((p) => p.id === projectId) || null
}

const openPreviewSettings = (project: Project) => {
  previewSettingsProject.value = project
  previewSettingsDraft.value = toPreviewSettings(project.settings)
}

const closePreviewSettings = async () => {
  const project = previewSettingsProject.value
  const draft = previewSettingsDraft.value
  previewSettingsProject.value = null
  if (!project) return

  const current = toPreviewSettings(project.settings)
  const changed = (Object.keys(current) as (keyof PreviewSettingsInput)[]).some((key) => current[key] !== draft[key])
  if (!changed) return

  try {
    // Only `settings` may differ; every other field (tags, technologies,
    // links, assets) is sent back untouched, so an empty local array can
    // never wipe stored rows.
    const fresh = await fetchProject(userStore.user?.id, project.id).catch(() => null)
    await $fetch('/api/projects', {
      method: 'PUT',
      query: { id: project.id },
      body: toProjectPayload(fresh || project, draft),
    })
    toast.add({ title: 'Preview settings saved', color: 'success' })
    await fetchData()
  } catch (e: any) {
    toast.add({ title: 'Failed to save preview settings', description: e.data?.statusMessage || e.message, color: 'error' })
  }
}

const previewWebsite = async () => {
  const userId = userStore.user?.id
  if (!userId) return
  try {
    const [preferences, templates] = await Promise.all([
      $fetch('/api/user-preferences', { query: { userId } }),
      $fetch('/api/templates'),
    ])
    const prefs = (preferences as any)?.data
    const list = ((templates as any) || []) as any[]
    const identifier = prefs?.template_identifier || list.find((template) => template.id === prefs?.template_id)?.identifier
    await navigateTo(identifier ? `/preview/${identifier}` : '/settings')
  } catch (e: any) {
    toast.add({ title: 'Could not open the website preview', description: e.data?.statusMessage || e.message, color: 'error' })
  }
}

const handleProjectCreated = async () => {
  showForm.value = false
  await fetchData()
}

const handleProjectUpdated = async () => {
  editing.value = null
  await fetchData()
}
</script>
