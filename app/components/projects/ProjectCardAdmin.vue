<script setup lang="ts">
import type { Project, ProjectAsset } from '~/types'
import { getStatusName, getStatusColor, formatDateRange, isPreviewable, getLinkIcon } from '~/composables/useProjectDisplay'

const props = defineProps<{ project: Project }>()
const emit = defineEmits<{ (e: 'edit', p: Project): void; (e: 'delete', p: Project): void; (e: 'toggle', p: Project): void; (e: 'settings', p: Project): void }>()

const showMedia = ref(false)

const settings = computed(() => ({
  showDescription: props.project.settings?.show_description ?? true,
  showCategory: props.project.settings?.show_category ?? true,
  showStatus: props.project.settings?.show_status ?? true,
  showDates: props.project.settings?.show_dates ?? true,
  showTags: props.project.settings?.show_tags ?? true,
  showTechnologies: props.project.settings?.show_technologies ?? true,
  showLinks: props.project.settings?.show_links ?? true,
  showAssets: props.project.settings?.show_assets ?? true,
}))

const previewImage = computed(() => (props.project.assets || []).find((a) => a.type === 'images'))

const openLink = (url: string) => {
  if (url) window.open(url, '_blank')
}

const openAsset = (asset: ProjectAsset) => {
  if (isPreviewable(asset)) showMedia.value = true
  else openLink(asset.url)
}
</script>

<template>
  <UCard class="bg-white dark:bg-gray-800 rounded-xl shadow-md border border-gray-200 dark:border-gray-700">
    <template #header>
      <div class="flex items-start justify-between gap-2">
        <h3 class="font-semibold text-gray-900 dark:text-white">{{ project.name }}</h3>
        <div class="flex items-center gap-1">
          <UButton icon="i-heroicons-cog-6-tooth" size="xs" variant="ghost" @click="emit('settings', project)" />
          <UButton icon="i-heroicons-pencil-square" size="xs" variant="ghost" @click="emit('edit', project)" />
          <UButton icon="i-heroicons-trash" size="xs" variant="ghost" color="error" @click="emit('delete', project)" />
          <USwitch :model-value="!project.hide_on_website" size="sm" @update:model-value="emit('toggle', project)" />
        </div>
      </div>
    </template>
    <div class="space-y-3 text-sm">
      <div v-if="settings.showCategory || settings.showStatus" class="flex flex-wrap gap-2">
        <UBadge v-if="settings.showCategory && project.category" color="neutral" variant="subtle">{{ project.category }}</UBadge>
        <UBadge v-if="settings.showStatus" :color="getStatusColor(project.status)" variant="subtle">{{ getStatusName(project.status) }}</UBadge>
      </div>
      <p v-if="settings.showDescription && project.description" class="text-gray-600 dark:text-gray-400 line-clamp-3">{{ project.description }}</p>
      <p v-if="settings.showDates && (project.start_date || project.end_date)" class="text-gray-500 dark:text-gray-400 text-xs">
        {{ formatDateRange(project.start_date, project.end_date) }}
      </p>
      <div v-if="settings.showTechnologies && project.technologies.length" class="flex flex-wrap gap-1">
        <UBadge v-for="t in project.technologies" :key="t" color="info" variant="subtle">{{ t }}</UBadge>
      </div>
      <div v-if="settings.showAssets && project.assets.length" class="flex flex-wrap gap-2">
        <UButton
          v-for="a in project.assets.slice(0, 4)"
          :key="a.id"
          size="xs"
          variant="soft"
          :icon="isPreviewable(a) ? 'i-heroicons-eye' : 'i-heroicons-document'"
          @click="openAsset(a)"
        >
          {{ a.display_name }}
        </UButton>
      </div>
      <div v-if="settings.showLinks && project.links.length" class="flex flex-wrap gap-2">
        <UButton v-for="l in project.links" :key="l.url" size="xs" variant="outline" :icon="getLinkIcon(l.type)" @click="openLink(l.url)">
          {{ l.title }}
        </UButton>
      </div>
    </div>
  </UCard>
  <div v-if="showMedia" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" @click="showMedia = false">
    <img
      v-if="previewImage"
      :src="previewImage.url"
      class="max-h-[80vh] max-w-full rounded-lg"
      @click.stop
    />
  </div>
</template>
