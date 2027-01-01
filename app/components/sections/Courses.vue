<template>
  <div class="space-y-4">
    <div v-if="!courses || courses.length === 0" class="text-center py-8 text-gray-500">
      <span class="text-4xl mb-4 block">🏆</span>
      <p>No courses data available</p>
    </div>

    <UCard 
      v-for="cert in courses" 
      :key="cert.id"
      class="bg-gray-50 dark:bg-gray-900 rounded-xl shadow-md border border-gray-200 dark:border-gray-700"
    >
      <div class="flex justify-between items-start flex-col md:flex-row gap-4 md:gap-0">
        <!-- Course Info -->
        <div class="flex-1 space-y-1">
          <!-- Certificate Name and Institute on same line -->
          <div class="flex flex-wrap items-baseline gap-2">
            <h4 class="font-bold text-gray-900 dark:text-white text-lg">{{ cert.name }},</h4>
            <p v-if="cert.institute_name" class="text-gray-900 dark:text-white font-medium">{{ cert.institute_name }}</p>
          </div>

          <!-- Date -->
          <p class="text-sm text-gray-600 dark:text-gray-400">
            {{ formatDateRange(cert.start_date, cert.end_date) }}
          </p>

          <!-- Description -->
          <p v-if="cert.description" class="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">
            {{ cert.description }}
          </p>

          <!-- Download Button -->
          <div v-if="cert.certificate_pdf" class="flex gap-2 mt-2">
            <UButton
              size="sm"
              color="neutral"
              variant="subtle"
              @click="downloadCertificate(cert.certificate_pdf, cert.name)"
            >
              <UIcon name="i-heroicons-document-arrow-down" class="w-4 h-4 mr-1 cursor-pointer" />
              Download Certificate
            </UButton>
          </div>
        </div>

        <!-- Action Buttons -->
        <ActionButtons 
          :item="cert"
          item-type="Course"
          :item-name="cert.name"
          @toggle-visibility="toggleVisibility"
          @edit="editCourse"
          @delete="deleteCourse"
        />
      </div>
    </UCard>

  </div>

  <!-- Edit Course Modal -->
  <FormsCourseEditForm 
    v-if="editingCourse"
    :course="editingCourse"
    @updated="handleCourseUpdated"
    @close="closeEditModal"
  />

  <!-- Delete Confirmation Modal -->
  <ModalsDeleteConfirmModal 
    v-if="showDeleteModal"
    :item-type="deleteItemType"
    :item-name="deleteItemName"
    :item-id="deleteItemId"
    :delete-api="deleteApi"
    @cancel="closeDeleteModal"
    @deleted="handleDeleteSuccess"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Course } from '@/types'

const props = defineProps<{
  courses: Course[]
}>()

const emit = defineEmits<{
  (e: 'deleted', courseId: number): void
  (e: 'updated', course: Course): void
  (e: 'visibilityToggled', course: Course): void
}>()

const showDeleteModal = ref(false)
const deleteItemType = ref('')
const deleteItemName = ref('')
const deleteItemId = ref(0)
const deleteApi = ref('')
const editingCourse = ref<Course | null>(null)

const deleteCourse = (course: Course) => {
  deleteItemType.value = 'Course'
  deleteItemName.value = course.name
  deleteItemId.value = course.id
  deleteApi.value = '/api/courses'
  showDeleteModal.value = true
}

const closeDeleteModal = () => {
  showDeleteModal.value = false
}

const handleDeleteSuccess = () => {
  showDeleteModal.value = false
  emit('deleted', deleteItemId.value)
}

const editCourse = (course: Course) => {
  editingCourse.value = course
}

const closeEditModal = () => {
  editingCourse.value = null
}

const handleCourseUpdated = (updatedCourse: Course) => {
  editingCourse.value = null
  emit('updated', updatedCourse)
}

const formatDateRange = (startDate?: string, endDate?: string) => {
  if (!startDate) return ''
  
  const start = new Date(startDate).toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short' 
  })
  
  if (!endDate) {
    return `Issued: ${start}`
  }
  
  const end = new Date(endDate).toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short' 
  })
  
  return `${start} - ${end}`
}

const toggleVisibility = async (course: Course) => {
  try {
    const response = await $fetch<{ success: boolean; course: Course }>('/api/courses.toggle', {
      method: 'POST',
      body: { id: course.id }
    })
    
    if (response.success) {
      emit('visibilityToggled', response.course)
    }
  } catch (error) {
    console.error('Error toggling course visibility:', error)
  }
}

const downloadCertificate = (url: string, filename: string) => {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.target = '_blank'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
</script>
