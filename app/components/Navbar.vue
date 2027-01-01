<template>
  <nav class="bg-white border-b border-gray-200 px-6 py-4 dark:bg-gray-900 dark:border-gray-700">
    <div class="flex items-center justify-between">
      <!-- Logo -->
      <NuxtLink to="/">
        <div class="flex items-center space-x-3">
          <div class="w-16 h-16 flex items-center justify-center">
            <img src="/dark_mode_logo.png" alt="Logo" class="w-full h-full object-contain hidden dark:block">
            <img src="/light_mode_logo.png" alt="Logo" class="w-full h-full object-contain block dark:hidden">
          </div>
          <div>
            <h1 class="text-lg font-bold text-gray-900 dark:text-white">Website Builder</h1>
            <p class="text-xs text-gray-500 dark:text-gray-400">Professional CMS</p>
          </div>
        </div>
      </NuxtLink>

      <!-- Nav Buttons (Desktop only) -->
      <div class="hidden lg:flex items-center space-x-1">
        <UButton 
          :variant="currentRoute === '/' ? 'solid' : 'ghost'"
          :color="currentRoute === '/' ? 'neutral' : 'gray'"
          class="px-4 py-2 rounded-lg cursor-pointer"
          :class="currentRoute === '/' ? 'text-white dark:text-black' : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'"
          @click="navigateTo('/')"
        >
          <UIcon name="i-heroicons-home" class="w-4 h-4 mr-2" />
          Dashboard
        </UButton>

        <UButton
          to="/projects"
          :variant="currentRoute === '/projects' ? 'solid' : 'ghost'"
          :color="currentRoute === '/projects' ? 'neutral' : 'gray'"
          class="px-4 py-2 rounded-lg cursor-pointer"
          :class="currentRoute === '/projects' ? 'text-white dark:text-black' : 'text-gray-700 dark:text-gray-300'"
          icon="i-heroicons-squares-2x2"
        >
          Projects
        </UButton>

        <UButton
          :variant="currentRoute === '/settings' ? 'solid' : 'ghost'"
          :color="currentRoute === '/settings' ? 'neutral' : 'gray'"
          class="px-4 py-2 rounded-lg cursor-pointer"
          :class="currentRoute === '/settings' ? 'text-white dark:text-black' : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'"
          @click="navigateTo('/settings')"
        >
          <UIcon name="i-heroicons-cog-6-tooth" class="w-4 h-4 mr-2" />
          Template Settings
        </UButton>

        <UButton 
          :variant="currentRoute === '/website' ? 'solid' : 'ghost'"
          :color="currentRoute === '/website' ? 'neutral' : 'gray'"
          class="px-4 py-2 rounded-lg cursor-pointer"
          :class="currentRoute === '/website' ? 'text-white dark:text-black' : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'"
          @click="navigateTo('/website')"
        >
          <UIcon name="i-heroicons-globe-alt" class="w-4 h-4 mr-2" />
          Domain Settings
        </UButton>

        <UButton 
          :variant="currentRoute === '/pricing' ? 'solid' : 'ghost'"
          :color="currentRoute === '/pricing' ? 'neutral' : 'gray'"
          size="md"
          class="cursor-pointer"
          :class="currentRoute === '/pricing' ? 'text-white dark:text-black' : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'"
          icon="i-heroicons-credit-card"
          @click="navigateTo('/pricing')"
        >
          Pricing Plans
        </UButton>

        <UButton 
          v-if="userStore.user?.is_super_admin"
          :variant="currentRoute === '/admin' ? 'solid' : 'ghost'"
          :color="currentRoute === '/admin' ? 'neutral' : 'gray'"
          class="px-4 py-2 rounded-lg cursor-pointer"
          :class="currentRoute === '/admin' ? 'text-white dark:text-black' : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'"
          @click="navigateTo('/admin')"
        >
          <UIcon name="i-heroicons-shield-check" class="w-4 h-4 mr-2" />
          Admin Panel
        </UButton>
      </div>

      <!-- Profile Dropdown (visible on all screens) -->
      <div class="flex items-center space-x-4">
        <UDropdownMenu :items="dropdownItems">
          <UButton variant="ghost" color="neutral" class="cursor-pointer">
            <UAvatar
              v-if="templateData?.userProfile?.profile_photo_url"
              :src="templateData.userProfile.profile_photo_url"
              size="2xl"
              rounded
            />
            <div 
              v-else
              class="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center dark:bg-white"
            >
              <span class="text-white font-medium text-sm dark:text-black">{{ userInitials }}</span>
            </div>
          </UButton>
        </UDropdownMenu>
      </div>
    </div>

    <FormsProfileForm
      v-if="showProfileForm"
      :profile="templateData?.userProfile || null"
      @updated="handleProfileUpdated"
      @close="showProfileForm = false"
    />
  </nav>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { useFetchTemplateData } from '../composables/useTemplateData'
import { useUserStore } from '../../stores/user'

const route = useRoute()
const currentRoute = computed(() => route.path)

const userStore = useUserStore()
const { data: templateData, refetch: refetchTemplateData } = useFetchTemplateData(userStore.user?.id)

// Edit Profile from the avatar menu (board behaviour). The dashboard loads its own
// copy of the profile, so bump a shared counter it watches to refetch.
const showProfileForm = ref(false)
const profileVersion = useState('profile-version', () => 0)
const handleProfileUpdated = async () => {
  showProfileForm.value = false
  profileVersion.value++
  await refetchTemplateData()
}

const config = useRuntimeConfig()
const logoutUrl = config.public.authentikLogoutUrl || '/logout'

const userInitials = computed(() => {
  const userProfile = templateData.value?.userProfile
  if (!userProfile) return 'U'
  return userProfile.name
    ? userProfile.name.split(' ').map(n => n[0]).join('').toUpperCase()
    : userProfile.username?.charAt(0).toUpperCase() || 'U'
})

// Reactive window width for responsive behavior
const windowWidth = ref(0)

onMounted(() => {
  if (process.client) {
    windowWidth.value = window.innerWidth
    window.addEventListener('resize', () => {
      windowWidth.value = window.innerWidth
    })
  }
})

const editProfileItem = { label: 'Edit Profile', icon: 'i-heroicons-user-circle', onSelect: () => { showProfileForm.value = true } }
const accountHeader = computed(() => [{
  type: 'label',
  label: templateData.value?.userProfile?.name || userStore.user?.username || 'User',
  description: userStore.user?.email || '',
}])

// Dropdown items - conditional based on screen size
const dropdownItems = computed(() => {
  const isMobile = windowWidth.value < 1024
  
  if (isMobile) {
    // On mobile, show all navigation items
    const items = [
      [
        { label: 'Dashboard', icon: 'i-heroicons-home', to: '/' },
        { label: 'Projects', icon: 'i-heroicons-squares-2x2', to: '/projects' },
        { label: 'Template Settings', icon: 'i-heroicons-cog-6-tooth', to: '/settings' },
        { label: 'Domain Settings', icon: 'i-heroicons-globe-alt', to: '/website' },
        { label: 'Pricing Plans', icon: 'i-heroicons-credit-card', to: '/pricing' }
      ]
    ]
    
    // Add admin panel if user is super admin
    if (userStore.user?.is_super_admin) {
      items[0].push({ label: 'Admin Panel', icon: 'i-heroicons-shield-check', to: '/admin' })
    }
    
    items.unshift(accountHeader.value)
    items.push([
      editProfileItem,
      { label: 'Logout', icon: 'i-lucide-log-out', to: logoutUrl }
    ])
    
    return items
  } else {
    return [
      accountHeader.value,
      [
        editProfileItem,
        { label: 'Logout', icon: 'i-lucide-log-out', to: logoutUrl }
      ]
    ]
  }
})
</script>
