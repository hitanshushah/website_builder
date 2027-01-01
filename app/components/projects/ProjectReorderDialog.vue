<script setup lang="ts">
import draggable from 'vuedraggable'
import type { Project } from '~/types'

const props = defineProps<{ projects: Project[] }>()
const emit = defineEmits<{ (e: 'save', ids: number[]): void; (e: 'close'): void }>()

const list = ref<Project[]>([...props.projects])
const dirty = computed(() => list.value.map((p) => p.id).join(',') !== props.projects.map((p) => p.id).join(','))
const saving = ref(false)

// A failed save leaves `saving` true; clear it whenever the project list is
// refreshed so a reopened dialog is not stuck with a disabled Save button.
watch(
  () => props.projects,
  () => { saving.value = false }
)

const save = async () => {
  saving.value = true
  emit('save', list.value.map((p) => p.id))
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-2xl p-6">
      <h3 class="text-lg font-semibold text-gray-900 dark:text-white mb-4">Reorder Projects</h3>
      <draggable v-model="list" item-key="id" handle=".drag-handle" class="space-y-2">
        <template #item="{ element, index }">
          <div class="flex items-center gap-3 bg-gray-50 dark:bg-gray-900 rounded-lg p-3 border border-gray-200 dark:border-gray-700">
            <UIcon name="i-heroicons-bars-3" class="drag-handle cursor-grab text-gray-400" />
            <span class="text-xs text-gray-400 w-6">{{ index + 1 }}</span>
            <div class="flex-1 min-w-0">
              <p class="font-medium text-gray-900 dark:text-white truncate">{{ element.name }}</p>
              <p class="text-xs text-gray-500 dark:text-gray-400 truncate">{{ element.category }}</p>
            </div>
          </div>
        </template>
      </draggable>
      <p v-if="!list.length" class="text-sm text-gray-500 dark:text-gray-400 text-center py-6">No public projects to reorder</p>
      <div class="flex justify-end gap-3 mt-4">
        <UButton color="neutral" variant="outline" @click="emit('close')">Cancel</UButton>
        <UButton color="primary" :disabled="!dirty || saving" :loading="saving" @click="save">Save Order</UButton>
      </div>
    </div>
  </div>
</template>
