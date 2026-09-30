<script setup lang="ts">
import type { Status } from '~/types'

defineProps<{ statuses: Status[]; categories: string[]; technologies: string[] }>()
const model = defineModel<{ search: string; categories: string[]; statuses: string[]; technologies: string[]; sortBy: string }>({ required: true })

let debounceTimer: ReturnType<typeof setTimeout> | undefined
const onSearch = (value: string) => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => { model.value.search = value }, 300)
}
const toggleValue = (arr: string[], value: string) => {
  const next = arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value]
  return next
}
const sortOptions = [
  { label: 'Newest First', value: 'created_at_desc' },
  { label: 'Oldest First', value: 'created_at_asc' },
  { label: 'Recently Updated', value: 'updated_at_desc' },
  { label: 'Least Recently Updated', value: 'updated_at_asc' },
  { label: 'Name A-Z', value: 'name_asc' },
  { label: 'Name Z-A', value: 'name_desc' },
]
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UInput icon="i-heroicons-magnifying-glass" placeholder="Search projects..." class="w-64"
      :model-value="model.search" @update:model-value="onSearch" />
    <USelect v-model="model.sortBy" :items="sortOptions" class="w-48" />
    <UPopover>
      <UButton color="neutral" variant="outline" icon="i-heroicons-funnel">Filters</UButton>
      <template #content>
        <div class="p-4 space-y-3 w-72">
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Categories</p>
            <div class="flex flex-wrap gap-1">
              <UBadge v-for="c in categories" :key="c" :color="model.categories.includes(c) ? 'primary' : 'neutral'"
                variant="subtle" class="cursor-pointer" @click="model.categories = toggleValue(model.categories, c)">{{ c }}</UBadge>
            </div>
          </div>
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Status</p>
            <div class="flex flex-wrap gap-1">
              <UBadge v-for="s in statuses" :key="s.key" :color="model.statuses.includes(s.key) ? 'primary' : 'neutral'"
                variant="subtle" class="cursor-pointer" @click="model.statuses = toggleValue(model.statuses, s.key)">{{ s.name }}</UBadge>
            </div>
          </div>
          <div>
            <p class="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Technologies</p>
            <div class="flex flex-wrap gap-1">
              <UBadge v-for="t in technologies" :key="t" :color="model.technologies.includes(t) ? 'primary' : 'neutral'"
                variant="subtle" class="cursor-pointer" @click="model.technologies = toggleValue(model.technologies, t)">{{ t }}</UBadge>
            </div>
          </div>
          <UButton size="xs" variant="ghost" @click="model.search = ''; model.categories = []; model.statuses = []; model.technologies = []">Clear All</UButton>
        </div>
      </template>
    </UPopover>
  </div>
</template>
