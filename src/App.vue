<script setup lang="ts">
import { ArrowUp } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AmbientBackground from './components/AmbientBackground.vue'
import BatchImportModal from './components/BatchImportModal.vue'
import CategoryModal from './components/CategoryModal.vue'
import ClockCalendarBar from './components/ClockCalendarBar.vue'
import ContextMenu from './components/ContextMenu.vue'
import DiyInspector from './components/DiyInspector.vue'
import InstallExtensionModal from './components/InstallExtensionModal.vue'
import NavigationViews from './components/NavigationViews.vue'
import QuickSections from './components/QuickSections.vue'
import SearchHub from './components/SearchHub.vue'
import SettingsDrawer from './components/SettingsDrawer.vue'
import SiteModal, { type SiteDraftPreset } from './components/SiteModal.vue'
import StartupOverlay from './components/StartupOverlay.vue'
import ToolsWorkbench from './components/ToolsWorkbench.vue'
import TopNavbar from './components/TopNavbar.vue'
import TopWidgetsLayoutButton from './components/TopWidgetsLayoutButton.vue'
import UndoToast from './components/UndoToast.vue'
import { useNavigationStore } from './composables/useNavigationStore'
import type { NavCategory, NavItem, SettingsSectionId } from './types/navigation'

const { settings, surfaceClass, showStartupModal, searchOpen, searchQuery, diyMode, toggleDiyMode } = useNavigationStore()

const showBackToTop = ref(false)

function onScroll() {
  showBackToTop.value = window.scrollY > 240
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function onGlobalEsc(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (siteModalOpen.value) siteModalOpen.value = false
  else if (categoryModalOpen.value) categoryModalOpen.value = false
  else if (batchModalOpen.value) batchModalOpen.value = false
  else if (toolsOpen.value) toolsOpen.value = false
  else if (installExtModalOpen.value) installExtModalOpen.value = false
  else if (settingsOpen.value) settingsOpen.value = false
  else if (showStartupModal.value) showStartupModal.value = false
  else if (searchOpen.value) {
    searchOpen.value = false
    searchQuery.value = ''
  } else if (diyMode.value) {
    toggleDiyMode(false)
  }
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('keydown', onGlobalEsc)
  onScroll()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('keydown', onGlobalEsc)
})

const siteModalOpen = ref(false)
const editingItem = ref<NavItem | null>(null)
const defaultCategoryId = ref<string | undefined>(undefined)
const siteInitialDraft = ref<SiteDraftPreset | null>(null)

const categoryModalOpen = ref(false)
const editingCategory = ref<NavCategory | null>(null)

const batchModalOpen = ref(false)
const toolsOpen = ref(false)
const settingsOpen = ref(false)
const settingsInitialSection = ref<SettingsSectionId | null>(null)
const installExtModalOpen = ref(false)

function openSettings(section?: SettingsSectionId | null) {
  settingsInitialSection.value = section ?? null
  settingsOpen.value = true
}

function openAddSite(categoryId?: string, subcategoryId?: string) {
  editingItem.value = null
  defaultCategoryId.value = categoryId
  siteInitialDraft.value = subcategoryId ? { categoryId, subcategoryId } : null
  siteModalOpen.value = true
}

function openAddSiteWithDraft(draft: SiteDraftPreset) {
  editingItem.value = null
  defaultCategoryId.value = draft.categoryId
  siteInitialDraft.value = draft
  siteModalOpen.value = true
}

function openEditSite(item: NavItem) {
  editingItem.value = item
  defaultCategoryId.value = item.categoryId
  siteInitialDraft.value = null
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
      @open-settings="openSettings()"
      @open-startup="showStartupModal = true"
      @open-install-ext="installExtModalOpen = true"
    />

    <!-- Main Content -->
    <main class="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-3 py-4 sm:px-6 lg:px-8">
      <!-- Pure Search Mode -->
      <SearchHub v-if="settings.pureSearchMode" />

      <!-- Full Navigation Workspace -->
      <template v-else>
        <TopWidgetsLayoutButton />
        <section
          v-if="
            settings.showClockCalendar ||
            settings.showBoardCard ||
            settings.showBrowserShortcuts ||
            settings.showPinned ||
            settings.showFrequent ||
            settings.showRecent ||
            settings.showRandom
          "
          class="top-widgets-grid"
          :class="{ 'top-widgets-uniform': settings.topRowUniformHeight }"
        >
          <ClockCalendarBar
            v-if="settings.showClockCalendar || settings.showBoardCard || settings.showBrowserShortcuts"
          />
          <QuickSections
            @edit-site="openEditSite"
            @add-pinned-site="openAddSiteWithDraft"
          />
        </section>
        <NavigationViews
          @add-site="openAddSite"
          @edit-site="openEditSite"
          @edit-category="openEditCategory"
        />
      </template>
    </main>

    <!-- Subtle Footer -->
    <footer class="wallpaper-adaptive-text py-5 text-center text-xs opacity-70">
      AstroScope Navi · Accent-Driven Navigation Homepage
    </footer>

    <!-- Lazy-Loaded Modals, Workbench & Right Settings Drawer -->
    <SiteModal
      v-if="siteModalOpen"
      :open="siteModalOpen"
      :editing-item="editingItem"
      :default-category-id="defaultCategoryId"
      :initial-draft="siteInitialDraft"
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
      :initial-section="settingsInitialSection"
      @close="settingsOpen = false; settingsInitialSection = null"
      @open-startup="showStartupModal = true"
      @open-install-ext="installExtModalOpen = true"
    />

    <InstallExtensionModal
      v-if="installExtModalOpen"
      :open="installExtModalOpen"
      @close="installExtModalOpen = false"
    />

    <StartupOverlay
      v-if="showStartupModal"
      :open="showStartupModal"
      @close="showStartupModal = false"
    />

    <!-- Floating Back-to-Top Button (bottom-right) -->
    <Transition
      enter-active-class="transition-all duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-3 scale-90"
      enter-to-class="opacity-100 translate-y-0 scale-100"
      leave-active-class="transition-all duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0 scale-100"
      leave-to-class="opacity-0 translate-y-3 scale-90"
    >
      <div
        v-if="showBackToTop"
        class="fixed right-5 bottom-5 z-20"
        :class="{ 'tooltip tooltip-left': settings.floatingIconLabels }"
        :data-tip="settings.locale === 'zh' ? '返回顶部' : 'Back to Top'"
      >
        <button
          type="button"
          class="btn btn-circle btn-sm sm:btn-md border border-base-content/15 shadow-lg hover:border-primary/50 hover:text-primary"
          :class="surfaceClass"
          @click="scrollToTop"
        >
          <ArrowUp class="h-4 w-4 sm:h-5 sm:w-5" />
        </button>
      </div>
    </Transition>

    <!-- Custom Context-Aware Right-Click Menu -->
    <ContextMenu
      @open-add-site="openAddSite"
      @open-edit-site="openEditSite"
      @open-add-category="openAddCategory"
      @open-edit-category="openEditCategory"
      @open-batch-import="batchModalOpen = true"
      @open-tools="toolsOpen = true"
      @open-settings="openSettings"
      @open-install-ext="installExtModalOpen = true"
    />

    <!-- Page-Wide DIY Mode Inspector -->
    <DiyInspector @open-settings="toggleDiyMode(false); openSettings($event)" />

    <!-- Theme-adaptive Undo Toast -->
    <UndoToast />
  </div>
</template>
