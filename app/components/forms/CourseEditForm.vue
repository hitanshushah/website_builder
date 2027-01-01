<template>
  <div class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 overflow-y-auto">
    <div class="bg-white dark:bg-gray-800 rounded-lg shadow-lg w-full max-w-2xl p-6 my-8 mx-4">
      <UForm :schema="schema" :state="state" @submit="onSubmit" @keydown.enter.prevent="" class="space-y-3">
        <!-- Header -->
        <div class="mb-3">
          <h3 class="text-lg font-semibold text-gray-900 dark:text-white">Edit Course</h3>
          <p class="text-sm text-gray-600 dark:text-gray-400">Update your course details</p>
        </div>

        <!-- Course Name and Institute Name -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <UFormField name="name" label="Course Name" required>
            <UInput v-model="state.name" placeholder="Enter course name" />
          </UFormField>

          <UFormField name="instituteName" label="Institute/Organization">
            <UInput v-model="state.instituteName" placeholder="Enter institute name" />
          </UFormField>

          <!-- Empty column for consistency -->
          <div></div>
        </div>

        <!-- Start Date and End Date -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <UFormField name="startDate" label="Issue Date">
            <UPopover>
              <UButton color="neutral" variant="subtle" icon="i-lucide-calendar" class="w-full justify-start">
                {{ startDateValue ? df.format(startDateValue.toDate(getLocalTimeZone())) : 'Select issue date' }}
              </UButton>
              <template #content>
                <UCalendar v-model="startDateValue" class="p-2" />
              </template>
            </UPopover>
          </UFormField>

          <UFormField name="endDate" label="Expiry Date">
            <UPopover :disabled="state.noExpiry">
              <UButton 
                color="neutral" 
                variant="subtle" 
                icon="i-lucide-calendar" 
                class="w-full justify-start"
                :disabled="state.noExpiry"
              >
                {{ endDateValue ? df.format(endDateValue.toDate(getLocalTimeZone())) : 'Select expiry date' }}
              </UButton>
              <template #content>
                <UCalendar 
                  v-model="endDateValue" 
                  class="p-2"
                  :min-value="startDateValue || undefined"
                />
              </template>
            </UPopover>
          </UFormField>

          <!-- Empty column for consistency -->
          <div></div>
        </div>

        <!-- No Expiry Checkbox -->
        <UFormField name="noExpiry" class="w-fit">
          <UCheckbox v-model="state.noExpiry" label="This course does not expire" />
        </UFormField>

        <!-- Description (Full Width) -->
        <UFormField name="description" label="Description" class="w-full">
          <UTextarea 
            v-model="state.description" 
            placeholder="Brief description of the course"
            :rows="3"
            class="w-full"
          />
        </UFormField>

        <!-- Certificate Upload -->
        <UFormField name="certificatePdf" label="Certificate Document">
          <UFileUpload 
            v-model="state.certificatePdf" 
            accept=".pdf,.png,.jpg,.jpeg,.gif,.webp" 
            class="min-h-32"
            :multiple="false"
          />
          <div class="text-xs text-gray-500 mt-1">
            PDF, PNG, JPG, JPEG, GIF, or WebP files. Max 10MB for PDFs, 5MB for images.
          </div>
          <div v-if="course.certificate_pdf && !state.certificatePdf" class="text-sm text-blue-600 dark:text-blue-400 mt-2">
            Current file: <a :href="course.certificate_pdf" target="_blank" class="underline">View current certificate</a>
          </div>
        </UFormField>

        <!-- Error Message -->
        <div v-if="error" class="text-red-600 text-sm bg-red-50 dark:bg-red-900/20 p-2 rounded-lg">
          {{ error }}
        </div>

        <!-- Buttons -->
        <div class="flex justify-end space-x-2 mt-3">
          <UButton type="button" color="neutral" @click="emit('close')" :disabled="loading">Cancel</UButton>
          <UButton type="submit" color="primary" :loading="loading" :disabled="loading">
            {{ loading ? 'Updating...' : 'Update Course' }}
          </UButton>
        </div>
      </UForm>
    </div>
  </div>
</template>

<script setup lang="ts">
import * as z from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { reactive, ref, watch, shallowRef } from 'vue'
import { useUserStore } from '../../../stores/user'
import type { Course } from '@/types'
import { CalendarDate, DateFormatter, getLocalTimeZone, parseDate } from '@internationalized/date'

const MAX_PDF_SIZE = 10 * 1024 * 1024 // 10MB for PDFs
const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5MB for images
const ACCEPTED_FILE_TYPES = [
  'application/pdf',
  'image/jpeg', 
  'image/jpg', 
  'image/png', 
  'image/gif', 
  'image/webp'
]

const props = defineProps<{
  course: Course
}>()

const emit = defineEmits<{
  (e: 'updated', course: Course): void
  (e: 'close'): void
}>()

const schema = z.object({
  name: z.string().min(1, 'Course name is required'),
  instituteName: z.string().optional(),
  description: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  noExpiry: z.boolean().optional(),
  certificatePdf: z
    .instanceof(File, {
      message: 'Please select a file.'
    })
    .optional()
    .refine((file) => {
      if (!file) return true
      return ACCEPTED_FILE_TYPES.includes(file.type)
    }, {
      message: 'Please upload a valid file (PDF, PNG, JPG, JPEG, GIF, or WebP).'
    })
    .refine((file) => {
      if (!file) return true
      const isPDF = file.type === 'application/pdf'
      const maxSize = isPDF ? MAX_PDF_SIZE : MAX_IMAGE_SIZE
      return file.size <= maxSize
    }, {
      message: 'The file is too large. Please choose a file smaller than 10MB for PDFs or 5MB for images.'
    })
})

type Schema = z.output<typeof schema>

const loading = ref(false)
const error = ref<string | null>(null)
const toast = useToast()

const df = new DateFormatter('en-US', { dateStyle: 'medium' })
const startDateValue = shallowRef<CalendarDate | null>(null)
const endDateValue = shallowRef<CalendarDate | null>(null)

// Initialize calendar values from existing course dates
if (props.course.start_date) {
  try {
    startDateValue.value = parseDate(props.course.start_date)
  } catch (e) {
    console.error('Error parsing start date:', e)
  }
}

if (props.course.end_date) {
  try {
    endDateValue.value = parseDate(props.course.end_date)
  } catch (e) {
    console.error('Error parsing end date:', e)
  }
}

const state = reactive<Schema>({
  name: props.course.name || '',
  instituteName: props.course.institute_name || '',
  description: props.course.description || '',
  startDate: props.course.start_date || '',
  endDate: props.course.end_date || '',
  noExpiry: !props.course.end_date, // If no end_date, assume no expiry
  certificatePdf: undefined
})

// Watch calendar changes and update state
watch(startDateValue, (newValue) => {
  if (newValue) {
    state.startDate = newValue.toString()
  } else {
    state.startDate = ''
  }
})

watch(endDateValue, (newValue) => {
  if (newValue) {
    state.endDate = newValue.toString()
  } else {
    state.endDate = ''
  }
})

// Watch noExpiry to clear endDate when checked
watch(
  () => state.noExpiry,
  (isNoExpiry) => {
    if (isNoExpiry) {
      state.endDate = ''
      endDateValue.value = null
    }
  }
)

// Watch to enforce endDate >= startDate when not no expiry
watch(
  [() => state.startDate, () => state.endDate, () => state.noExpiry],
  ([newStart, newEnd, noExpiry]) => {
    if (!noExpiry && newStart && newEnd && newEnd < newStart) {
      state.endDate = newStart
      if (newStart) {
        try {
          endDateValue.value = parseDate(newStart)
        } catch (e) {
          console.error('Error parsing date:', e)
        }
      }
    }
  }
)

async function onSubmit(event: FormSubmitEvent<Schema>) {
  try {
    loading.value = true
    error.value = null

    let certificateUrl = props.course.certificate_pdf

    // Upload new certificate if provided
    if (state.certificatePdf) {
      const userStore = useUserStore()
      const formData = new FormData()
      formData.append('file', state.certificatePdf)
      formData.append('username', userStore.user?.username || 'user')
      formData.append('fileType', 'certificate')

      const uploadResponse = await $fetch('/api/upload', {
        method: 'POST',
        body: formData
      })

      if (uploadResponse.success) {
        certificateUrl = uploadResponse.url
      }
    }

    // Prepare course data
    const courseData = {
      id: props.course.id,
      name: state.name,
      description: state.description || null,
      start_date: state.startDate || null,
      end_date: state.noExpiry ? null : (state.endDate || null),
      institute_name: state.instituteName || null,
      certificate_pdf: certificateUrl
    }

    const response = await $fetch('/api/courses', {
      method: 'PUT',
      body: courseData
    })

    if (response.success) {
      toast.add({
        title: 'Course updated successfully',
        color: 'success'
      })
      emit('updated', response.course)
      emit('close')
    }
  } catch (err: any) {
    console.error('Error updating course:', err)
    
    toast.add({
      title: 'Failed to update course',
      color: 'error'
    })
    
    if (err.statusCode === 400) {
      error.value = err.data?.message || 'Please check your input data'
    } else if (err.statusCode === 404) {
      error.value = 'Course not found'
    } else {
      error.value = err.data?.message || err.message || 'Failed to update course'
    }
  } finally {
    loading.value = false
  }
}
</script>