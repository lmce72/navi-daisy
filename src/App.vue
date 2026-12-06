<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'
import AmbientBackground from './components/AmbientBackground.vue'
import ClockCalendarBar from './components/ClockCalendarBar.vue'
import NavigationViews from './components/NavigationViews.vue'
import QuickSections from './components/QuickSections.vue'
import SearchHub from './components/SearchHub.vue'
import TopNavbar from './components/TopNavbar.vue'
import UndoToast from './components/UndoToast.vue'
import { useNavigationStore } from './composables/useNavigationStore'
import type { NavCategory, NavItem } from './types/navigation'

// Lazy-loaded modules (load heavy modals/tools on demand)
const SiteModal = defineAsyncComponent(() => import('./components/SiteModal.vue'))
const CategoryModal = defineAsyncComponent(() => import('./components/CategoryModal.vue'))
const BatchImportModal = defineAsyncComponent(() => import('./components/BatchImportModal.vue'))
const SettingsDrawer = defineAsyncComponent(() => import('./components/SettingsDrawer.vue'))
const StartupOverlay = defineAsyncComponent(() => import('./components/StartupOverlay.vue'))
const ToolsWorkbench = defineAsyncComponent(() => import('./components/ToolsWorkbench.vue'))

const { settings, showStartupModal } = useNavigationStore()

const siteModalOpen = ref(false)
const editingItem = ref<NavItem | null>(null)
const defaultCategoryId = ref<string | undefined>(undefined)

const categoryModalOpen = ref(false)
const editingCategory = ref<NavCategory | null>(null)

const batchModalOpen = ref(false)
const toolsOpen = ref(false)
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
    <AmbientBackground />

    <!-- Transparent Top Navigation Bar (with centered expandable search) -->
    <TopNavbar
      @open-add-site="openAddSite()"
      @open-add-category="openAddCategory"
      @open-batch-import="batchModalOpen = true"
      @open-tools="toolsOpen = true"
      @open-settings="settingsOpen = true"
      @open-startup="showStartupModal = true"
    />

    <!-- Main Content -->
    <main class="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-3 py-4 sm:px-6 lg:px-8">
      <!-- Pure Search Mode -->
      <SearchHub v-if="settings.pureSearchMode" />

      <!-- Full Navigation Workspace -->
      <template v-else>
        <ClockCalendarBar v-if="settings.showClockCalendar" />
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
      AstroScope Navi · Accent-Driven Navigation Homepage
    </footer>

    <!-- Lazy-Loaded Modals, Workbench & Right Settings Drawer -->
    <SiteModal
      v-if="siteModalOpen"
      :open="siteModalOpen"
      :editing-item="editingItem"
      :default-category-id="defaultCategoryId"
      @close="siteModalOpen = false"
    />

    <CategoryModal
      v-if="categoryModalOpen"
      :open="categoryModalOpen"
      :editing-category="editingCategory"
      @close="categoryModalOpen = false"
    />

    <BatchImportModal
      v-if="batchModalOpen"
      :open="batchModalOpen"
      @close="batchModalOpen = false"
    />

    <ToolsWorkbench
      v-if="toolsOpen"
      :open="toolsOpen"
      @close="toolsOpen = false"
    />

    <SettingsDrawer
      v-if="settingsOpen"
      :open="settingsOpen"
      @close="settingsOpen = false"
      @open-startup="showStartupModal = true"
    />

    <StartupOverlay
      v-if="showStartupModal"
      :open="showStartupModal"
      @close="showStartupModal = false"
    />

    <!-- Theme-adaptive Undo Toast -->
    <UndoToast />
  </div>
</template>
