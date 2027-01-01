<script setup lang="ts">
import type { Project, ProjectAsset } from '~/types'
import { getStatusName, getStatusColor, formatProjectDates, getLinkIcon } from '~/composables/useProjectDisplay'

const props = defineProps<{ project: Project }>()
const emit = defineEmits<{ (e: 'edit', p: Project): void; (e: 'delete', p: Project): void; (e: 'toggle', p: Project): void; (e: 'settings', p: Project): void }>()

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

// Board behaviour: images/videos go in a carousel, everything else is a document chip.
const media = computed(() => (props.project.assets || []).filter((a) => a.type === 'images' || a.type === 'videos'))
const documents = computed(() => (props.project.assets || []).filter((a) => a.type !== 'images' && a.type !== 'videos'))
const thumbnail = computed(() => media.value.find((a) => a.type === 'images'))
const dates = computed(() => formatProjectDates(props.project.start_date, props.project.end_date))

const showMedia = ref(false)
const activeIndex = ref(0)
const carousel = ref<any>()

const openMedia = (index = 0) => {
  activeIndex.value = index
  showMedia.value = true
  nextTick(() => carousel.value?.emblaApi?.scrollTo(index, true))
}
const selectMedia = (i: number) => {
  activeIndex.value = i
  carousel.value?.emblaApi?.scrollTo(i)
}
const onEscape = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && showMedia.value) showMedia.value = false
}
onMounted(() => window.addEventListener('keydown', onEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))

const openUrl = (url: string) => {
  if (url) window.open(url, '_blank')
}
const isVideo = (a: ProjectAsset) => a.type === 'videos'
</script>

<template>
  <UCard class="bg-white dark:bg-gray-800 rounded-xl shadow-md border border-gray-200 dark:border-gray-700">
    <template #header>
      <div class="flex items-start justify-between gap-2">
        <h3 class="font-semibold text-gray-900 dark:text-white">{{ project.name }}</h3>
        <div class="flex items-center gap-1">
          <UButton icon="i-heroicons-cog-6-tooth" size="xs" variant="ghost" aria-label="Preview settings" @click="emit('settings', project)" />
          <UButton icon="i-heroicons-pencil-square" size="xs" variant="ghost" aria-label="Edit project" @click="emit('edit', project)" />
          <UButton icon="i-heroicons-trash" size="xs" variant="ghost" color="error" aria-label="Delete project" @click="emit('delete', project)" />
          <USwitch :model-value="!project.hide_on_website" size="sm" aria-label="Show on website" @update:model-value="emit('toggle', project)" />
        </div>
      </div>
    </template>
    <div class="space-y-3 text-sm">
      <button
        v-if="settings.showAssets && thumbnail"
        type="button"
        class="relative block w-full overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-900"
        @click="openMedia(media.indexOf(thumbnail))"
      >
        <img :src="thumbnail.url" :alt="thumbnail.display_name" class="h-40 w-full object-cover" loading="lazy" />
        <span v-if="media.length > 1" class="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-0.5 text-xs text-white">
          +{{ media.length - 1 }}
        </span>
      </button>
      <UButton
        v-else-if="settings.showAssets && media.length"
        size="xs"
        variant="soft"
        icon="i-heroicons-play"
        @click="openMedia(0)"
      >
        {{ media.length }} video{{ media.length > 1 ? 's' : '' }}
      </UButton>

      <div v-if="(settings.showCategory && project.category) || (settings.showStatus && project.status)" class="flex flex-wrap gap-2">
        <UBadge v-if="settings.showCategory && project.category" color="neutral" variant="subtle">{{ project.category }}</UBadge>
        <UBadge v-if="settings.showStatus && project.status" :color="getStatusColor(project.status)" variant="subtle">{{ getStatusName(project.status) }}</UBadge>
      </div>
      <p v-if="settings.showDescription && project.description" class="text-gray-600 dark:text-gray-400 line-clamp-3 whitespace-pre-line">{{ project.description }}</p>
      <p v-if="settings.showDates && dates" class="flex items-center gap-1 text-gray-500 dark:text-gray-400 text-xs">
        <UIcon name="i-heroicons-calendar" class="h-3.5 w-3.5" />{{ dates }}
      </p>
      <div v-if="settings.showTags && project.tags?.length" class="flex flex-wrap gap-1">
        <UBadge v-for="t in project.tags" :key="t" color="neutral" variant="outline">{{ t }}</UBadge>
      </div>
      <div v-if="settings.showTechnologies && project.technologies?.length" class="flex flex-wrap gap-1">
        <UBadge v-for="t in project.technologies" :key="t" color="info" variant="subtle">{{ t }}</UBadge>
      </div>
      <div v-if="settings.showAssets && documents.length" class="flex flex-wrap gap-2">
        <UButton v-for="d in documents" :key="d.id" size="xs" variant="soft" icon="i-heroicons-document-arrow-down" @click="openUrl(d.url)">
          {{ d.display_name }}
        </UButton>
      </div>
      <div v-if="settings.showLinks && project.links?.length" class="flex flex-wrap gap-2">
        <UButton v-for="l in project.links" :key="l.url" size="xs" variant="outline" :icon="getLinkIcon(l.type)" @click="openUrl(l.url)">
          {{ l.title }}
        </UButton>
      </div>
    </div>
  </UCard>

  <div v-if="showMedia" class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" @click.self="showMedia = false">
    <div class="relative w-full max-w-5xl rounded-lg bg-white p-6 shadow-lg dark:bg-gray-800">
      <button
        type="button"
        aria-label="Close"
        class="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600"
        @click="showMedia = false"
      >
        <UIcon name="i-heroicons-x-mark" class="h-5 w-5 text-gray-600 dark:text-gray-300" />
      </button>
      <UCarousel ref="carousel" v-slot="{ item }" :items="media" arrows class="mx-auto mb-4 w-full" @select="activeIndex = $event">
        <video v-if="isVideo(item)" :src="item.url" controls class="mx-auto max-h-[70vh] rounded-lg" />
        <img v-else :src="item.url" :alt="item.display_name" class="mx-auto max-h-[70vh] rounded-lg object-contain" />
      </UCarousel>
      <div v-if="media.length > 1" class="flex flex-wrap justify-center gap-2 pt-2">
        <button
          v-for="(m, i) in media"
          :key="m.id"
          type="button"
          class="h-16 w-16 cursor-pointer opacity-40 transition-opacity hover:opacity-100"
          :class="{ 'opacity-100': activeIndex === i }"
          @click="selectMedia(i)"
        >
          <img v-if="!isVideo(m)" :src="m.url" :alt="m.display_name" class="h-full w-full rounded-md object-cover" />
          <span v-else class="flex h-full w-full items-center justify-center rounded-md bg-gray-200 dark:bg-gray-700">
            <UIcon name="i-heroicons-play" class="h-6 w-6" />
          </span>
        </button>
      </div>
    </div>
  </div>
</template>
