<script setup lang="ts">
import { ref } from 'vue'
import AmbientBackground from './components/AmbientBackground.vue'
import BatchImportModal from './components/BatchImportModal.vue'
import CategoryModal from './components/CategoryModal.vue'
import NavigationViews from './components/NavigationViews.vue'
import QuickSections from './components/QuickSections.vue'
import SearchHub from './components/SearchHub.vue'
import SettingsDrawer from './components/SettingsDrawer.vue'
import SiteModal from './components/SiteModal.vue'
import StartupOverlay from './components/StartupOverlay.vue'
import TopNavbar from './components/TopNavbar.vue'
import UndoToast from './components/UndoToast.vue'
import { useNavigationStore } from './composables/useNavigationStore'
import type { NavCategory, NavItem } from './types/navigation'

const { settings, showStartupModal } = useNavigationStore()

const siteModalOpen = ref(false)
const editingItem = ref<NavItem | null>(null)
const defaultCategoryId = ref<string | undefined>(undefined)

const categoryModalOpen = ref(false)
const editingCategory = ref<NavCategory | null>(null)

const batchModalOpen = ref(false)
const settingsOpen = ref(false)

function openAddSite(categoryId?: string) {
  editingItem.value = null
  defaultCategoryId.value = categoryId
  siteModalOpen.value = true
}

function openEditSite(item: NavItem) {
  editingItem.value = item
  defaultCategoryId.value = item.categoryId
  siteModalOpen.value = true
}

function openAddCategory() {
  editingCategory.value = null
  categoryModalOpen.value = true
}

function openEditCategory(cat: NavCategory) {
  editingCategory.value = cat
  categoryModalOpen.value = true
}
</script>

<template>
  <div class="relative flex min-h-screen flex-col text-base-content">
    <!-- Atmospheric translucent background -->
    <AmbientBackground :scene="settings.ambientScene" />

    <!-- Top Navigation Bar -->
    <TopNavbar
      @open-add-site="openAddSite()"
      @open-add-category="openAddCategory"
      @open-batch-import="batchModalOpen = true"
      @open-settings="settingsOpen = true"
      @open-startup="showStartupModal = true"
    />

    <!-- Main Content -->
    <main class="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <!-- Multi-Engine Search & AI Quick Jump -->
      <SearchHub />

      <!-- Full Navigation Workspace (hidden in pure search mode) -->
      <template v-if="!settings.pureSearchMode">
        <QuickSections />
        <NavigationViews
          @add-site="openAddSite"
          @edit-site="openEditSite"
          @edit-category="openEditCategory"
        />
      </template>
    </main>

    <!-- Subtle Footer -->
    <footer class="py-5 text-center text-xs opacity-50">
      Navi Daisy · Built with Vite + Vue 3 + Tailwind CSS + daisyUI
    </footer>

    <!-- Modals & Right Settings Drawer -->
    <SiteModal
      :open="siteModalOpen"
      :editing-item="editingItem"
      :default-category-id="defaultCategoryId"
      @close="siteModalOpen = false"
    />

    <CategoryModal
      :open="categoryModalOpen"
      :editing-category="editingCategory"
      @close="categoryModalOpen = false"
    />

    <BatchImportModal :open="batchModalOpen" @close="batchModalOpen = false" />

    <SettingsDrawer
      :open="settingsOpen"
      @close="settingsOpen = false"
      @open-startup="showStartupModal = true"
    />

    <StartupOverlay :open="showStartupModal" @close="showStartupModal = false" />

    <!-- Theme-adaptive Undo Toast -->
    <UndoToast />
  </div>
</template>
