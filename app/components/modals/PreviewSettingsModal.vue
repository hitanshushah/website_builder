<script setup lang="ts">
const model = defineModel<{ showDescription: boolean; showCategory: boolean; showStatus: boolean; showDates: boolean; showTags: boolean; showTechnologies: boolean; showLinks: boolean; showAssets: boolean }>({ required: true })
const emit = defineEmits<{ (e: 'close'): void }>()

const rows = [
  { key: 'showDescription', label: 'Show Description' },
  { key: 'showCategory', label: 'Show Category' },
  { key: 'showStatus', label: 'Show Status' },
  { key: 'showDates', label: 'Show Dates' },
  { key: 'showTags', label: 'Show Tags' },
  { key: 'showTechnologies', label: 'Show Technologies' },
  { key: 'showLinks', label: 'Show Links' },
  { key: 'showAssets', label: 'Show Assets' },
] as const
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-md p-6">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Customize Project Preview</h3>
      <div class="space-y-2">
        <div v-for="row in rows" :key="row.key" class="flex items-center justify-between py-1">
          <span class="text-sm text-gray-700 dark:text-gray-300">{{ row.label }}</span>
          <USwitch v-model="model[row.key]" size="sm" />
        </div>
      </div>
      <div class="flex justify-end mt-4">
        <UButton color="neutral" variant="outline" @click="emit('close')">Close</UButton>
      </div>
    </div>
  </div>
</template>
