<script setup lang="ts">
import ProjectsDashboard from '~/components/projects/ProjectsDashboard.vue'
import { useUserStore } from '../../stores/user'

onMounted(async () => {
  await useUserStore().fetchUser()
})
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 py-8">
    <ProjectsDashboard />
  </div>
</template>
