<template>
  <div class="w-full">
    <div v-if="!userProfile" class="text-center py-8 text-gray-500">
      <span class="text-4xl mb-4 block">⚠️</span>
      <p>No profile data available</p>
    </div>

    <UCard
      v-else
      class=" bg-gray-50 dark:bg-gray-900 rounded-xl shadow-md border border-gray-200 dark:border-gray-700"
    >
      <div class="flex items-start justify-between flex-col md:flex-row gap-4">
        <!-- Left: Avatar + Info -->
      <div class="flex items-start gap-6 flex-col md:flex-row">
        <!-- Avatar -->
         <div class="mt-1">
          <UAvatar
            v-if="userProfile.profile_photo_url"
            :src="userProfile.profile_photo_url"
            size="3xl"
            rounded
          />
          <div v-else class="flex flex-col items-center gap-2">
            <div class="text-center">
              <p class="text-xs text-gray-500 dark:text-gray-400 mb-1">Add your profile picture</p>
              <UButton
                size="xs"
                variant="ghost"
                color="primary"
                label="Edit Profile"
                class="cursor-pointer"
                @click="showProfileForm = true"
              />
            </div>
          </div>
        </div>

        <!-- Info -->
        <div>
          <h3 class="text-xl font-bold text-gray-900 dark:text-gray-100">
            {{ userProfile.name || userProfile.username }}
          </h3>

          <p v-if="userProfile.designation" class="text-lg text-primary font-medium mb-2">
            {{ userProfile.designation }}
          </p>

          <p v-if="userProfile.bio" class="text-gray-700 dark:text-gray-300 leading-relaxed mb-2 whitespace-pre-line">
            {{ userProfile.bio }}
          </p>
          <div v-else class="flex items-center gap-2 mb-2">
            <UIcon name="i-heroicons-user" class="text-gray-400" />
            <span class="text-xs text-gray-500 dark:text-gray-400">Add your bio</span>
            <UButton
              size="xs"
              variant="ghost"
              color="primary"
              label="Edit Profile"
              class="cursor-pointer"
              @click="showProfileForm = true"
            />
          </div>

          <!-- Location + Email -->
          <div class="flex flex-wrap gap-2 md:gap-6 text-gray-600 dark:text-gray-400 text-sm mb-3">
            <div v-if="userProfile.street || userProfile.city || userProfile.province || userProfile.country" class="flex items-center gap-2">
              <UIcon name="i-heroicons-map-pin" />
              <span>{{ [userProfile.street, userProfile.city, userProfile.province, userProfile.country].filter(Boolean).join(', ') }}</span>
            </div>
            <div v-if="userProfile.email" class="flex items-center gap-2">
              <UIcon name="i-heroicons-envelope" />
              <span>{{ userProfile.email }}</span>
            </div>
          </div>

          <!-- Buttons below Location + Email -->
          <div v-if="userProfile.links?.length" class="flex flex-wrap gap-3 mt-2">
            <UButton
              v-for="link in userProfile.links"
              :key="link.url"
              variant="subtle"
              size="sm"
              :label="link.title"
              @click="openLink(link.url)"
              color="neutral"
              icon="i-heroicons-arrow-top-right-on-square-16-solid"
              class="flex items-center gap-2 cursor-pointer"
            />
          </div>
          <div v-else class="flex items-center gap-2 mt-2">
            <UIcon name="i-heroicons-link" class="text-gray-400" />
            <span class="text-xs text-gray-500 dark:text-gray-400">Add your social links</span>
            <UButton
              size="xs"
              variant="ghost"
              color="primary"
              label="Edit Profile"
              class="cursor-pointer"
              @click="showProfileForm = true"
            />
          </div>
        </div>
      </div>


        <!-- Right: Edit action + Multiple Document Buttons -->
        <div class="flex flex-col items-end gap-3">
          <UButton
            size="sm"
            color="primary"
            variant="subtle"
            icon="i-heroicons-pencil-square"
            class="cursor-pointer"
            @click="showProfileForm = true"
          >
            Edit Profile
          </UButton>

          <div v-if="userProfile.documents?.length" class="flex flex-wrap gap-2 justify-end">
            <div v-for="doc in userProfile.documents" :key="doc.id" class="flex items-center gap-1">
              <UButton
                size="sm"
                variant="subtle"
                color="neutral"
                icon="i-heroicons-document-text"
                @click="downloadDocument(doc.url, doc.display_name)"
                class="cursor-pointer"
              >
                {{ doc.display_name }}
              </UButton>
              <UButton
                icon="i-heroicons-x-mark"
                size="xs"
                variant="ghost"
                color="error"
                class="cursor-pointer"
                :disabled="deletingDocumentId === doc.id"
                @click="deleteDocument(doc)"
              />
            </div>
          </div>
          <div v-else class="flex flex-col items-center gap-2 text-center">
            <UIcon name="i-heroicons-document-text" class="text-2xl text-gray-400" />
            <p class="text-xs text-gray-500 dark:text-gray-400">Add your resume</p>
            <UButton
              size="xs"
              variant="ghost"
              color="primary"
              label="Edit Profile"
              class="cursor-pointer"
              @click="showProfileForm = true"
            />
          </div>
        </div>
      </div>
    </UCard>

    <FormsProfileForm
      v-if="showProfileForm"
      :profile="userProfile"
      @updated="handleProfileUpdated"
      @close="showProfileForm = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ProjectAsset, UserProfile } from '@/types'

const props = defineProps<{
  userProfile: UserProfile | null
}>()

const emit = defineEmits<{
  (e: 'updated', profile: UserProfile): void
}>()

const toast = useToast()

const userProfile = computed(() => props.userProfile)
const showProfileForm = ref(false)
const deletingDocumentId = ref<number | null>(null)

const openLink = (url: string) => {
  window.open(url, '_blank')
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

const deleteDocument = async (document: ProjectAsset) => {
  deletingDocumentId.value = document.id
  try {
    await $fetch('/api/profile/assets', { method: 'DELETE', query: { id: document.id } })
    toast.add({ title: 'Document removed', color: 'success' })
    if (props.userProfile) {
      emit('updated', {
        ...props.userProfile,
        documents: (props.userProfile.documents || []).filter((doc) => doc.id !== document.id),
      })
    }
  } catch (err: any) {
    toast.add({ title: 'Failed to remove document', description: err.data?.statusMessage || err.message, color: 'error' })
  } finally {
    deletingDocumentId.value = null
  }
}

const handleProfileUpdated = (updated: UserProfile) => {
  showProfileForm.value = false
  emit('updated', updated)
}
</script>
