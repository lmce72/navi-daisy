<script setup lang="ts">
import {
  ChevronDown,
  Cloud,
  CloudCheck,
  CloudOff,
  Folder,
  FolderPlus,
  Grid2x2,
  Languages,
  LayoutGrid,
  LayoutList,
  Lock,
  Menu,
  Monitor,
  Moon,
  Orbit,
  Pin,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  SquareMousePointer,
  Sun,
  Table2,
  Wrench,
} from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { CategoryViewMode, ViewMode } from '../types/navigation'
import { getViewComboBlockedReason, isViewComboAllowed } from '../utils/viewModes'
import AppIcon from './AppIcon.vue'
import SearchHub from './SearchHub.vue'

const emit = defineEmits<{
  (e: 'open-add-site'): void
  (e: 'open-add-category'): void
  (e: 'open-batch-import'): void
  (e: 'open-tools'): void
  (e: 'open-settings'): void
  (e: 'open-startup'): void
  (e: 'open-install-ext'): void
}>()

const {
  settings,
  profiles,
  activeProfile,
  searchOpen,
  isExtensionRuntime,
  effectiveAccentFg,
  cloudSync,
  syncState,
  diyMode,
  t,
  setCategoryViewMode,
  setViewMode,
  isCurrentViewDefault,
  saveCurrentViewAsDefault,
  toggleDiyMode,
  getDiyStyleFor,
  getDiyHoverClassFor,
  selectProfile,
  updateActiveProfile,
  createCustomProfile,
} = useNavigationStore()

const modeIcon = computed(() => {
  if (activeProfile.value.colorMode === 'system') return Monitor
  return activeProfile.value.colorMode === 'dark' ? Moon : Sun
})

const syncStatusTooltip = computed(() => {
  const isZh = settings.value.locale === 'zh'
  if (syncState.value === 'syncing') return isZh ? '正在自动云同步…' : 'Syncing with cloud…'
  if (syncState.value === 'synced') return isZh ? '云端同步已完成' : 'Cloud sync complete'
  if (syncState.value === 'error') return isZh ? '云端同步失败（点击查看）' : 'Cloud sync failed'
  return cloudSync.value.autoSync
    ? `${t.value.batchImport} (${isZh ? '自动同步已开启' : 'Auto-sync ON'})`
    : t.value.batchImport
})

function cycleColorMode() {
  const order = ['system', 'light', 'dark'] as const
  const idx = order.indexOf(activeProfile.value.colorMode)
  const next = order[(idx + 1) % order.length]!
  updateActiveProfile({ colorMode: next })
}

function toggleLocale() {
  settings.value.locale = settings.value.locale === 'zh' ? 'en' : 'zh'
}

const mobileMenuOpen = ref(false)
const atmosphereMenuOpen = ref(false)
const viewMenuOpen = ref(false)
const isScrolled = ref(false)
const headerRef = ref<HTMLElement | null>(null)

function onWindowScroll() {
  isScrolled.value = window.scrollY > 12
}

function closeDropdown() {
  mobileMenuOpen.value = false
  atmosphereMenuOpen.value = false
  viewMenuOpen.value = false
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

function onGlobalPointerDown(e: MouseEvent) {
  if (!mobileMenuOpen.value && !atmosphereMenuOpen.value && !viewMenuOpen.value) return
  if (headerRef.value && headerRef.value.contains(e.target as Node)) return
  closeDropdown()
}

function pickProfile(id: string) {
  selectProfile(id)
  closeDropdown()
}

function addNewProfile() {
  createCustomProfile()
  closeDropdown()
  emit('open-settings')
}

const categoryViewOptions: Array<{ id: CategoryViewMode; icon: typeof Folder }> = [
  { id: 'icon', icon: Folder },
  { id: 'tile', icon: Table2 },
  { id: 'list', icon: LayoutList },
]

const siteViewOptions: Array<{ id: ViewMode; icon: typeof LayoutGrid }> = [
  { id: 'tile', icon: LayoutGrid },
  { id: 'icon', icon: Grid2x2 },
  { id: 'list', icon: LayoutList },
]

const currentViewIcon = computed(
  () => siteViewOptions.find((v) => v.id === settings.value.viewMode)?.icon ?? LayoutGrid,
)

const currentViewSummary = computed(() => {
  const catText = t.value.views.categoryModes[settings.value.categoryViewMode]
  const siteText = t.value.views[settings.value.viewMode]
  return `${catText} · ${siteText}`
})

function selectCategoryView(mode: CategoryViewMode, closeAfter = false) {
  if (!isViewComboAllowed(mode, settings.value.viewMode)) return
  setCategoryViewMode(mode)
  if (closeAfter) {
    viewMenuOpen.value = false
    mobileMenuOpen.value = false
  }
}

function selectSiteView(mode: ViewMode, closeAfter = false) {
  if (!isViewComboAllowed(settings.value.categoryViewMode, mode)) return
  setViewMode(mode)
  if (closeAfter) {
    viewMenuOpen.value = false
    mobileMenuOpen.value = false
  }
}

function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && (mobileMenuOpen.value || atmosphereMenuOpen.value || viewMenuOpen.value)) {
    closeDropdown()
    return
  }
  if (
    e.key === '/' &&
    document.activeElement?.tagName !== 'INPUT' &&
    document.activeElement?.tagName !== 'TEXTAREA' &&
    document.activeElement?.tagName !== 'SELECT'
  ) {
    e.preventDefault()
    searchOpen.value = true
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('mousedown', onGlobalPointerDown)
  window.addEventListener('scroll', onWindowScroll, { passive: true })
  onWindowScroll()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('mousedown', onGlobalPointerDown)
  window.removeEventListener('scroll', onWindowScroll)
})
</script>

<template>
  <header
    ref="headerRef"
    class="sticky top-0 z-30 border-b border-transparent bg-transparent transition-all duration-300"
  >
    <div class="navbar min-h-14 px-2.5 sm:px-6 gap-1.5 sm:gap-2">
      <!-- Left: Brand Pill + Standalone Circular Radar Search Button -->
      <div class="navbar-start min-w-0 flex-1 md:flex-none w-auto flex items-center gap-2">
        <div class="relative max-w-full">
          <button
            type="button"
            data-diy-id="navbar-brand"
            data-diy-group="navbar"
            :data-diy-label="settings.locale === 'zh' ? '顶部品牌胶囊' : 'Brand Pill'"
            :data-diy-group-label="settings.locale === 'zh' ? '顶部导航组件' : 'Top Navbar'"
            class="flex max-w-full cursor-pointer items-center gap-2 rounded-full border pl-1.5 pr-3 sm:pr-3.5 py-1 text-left backdrop-blur-xl transition-all hover:bg-base-100/90 hover:border-base-content/20"
            :class="[
              isScrolled
                ? 'border-base-content/15 bg-base-100/85 shadow-md'
                : 'border-base-content/12 bg-base-100/65 shadow-sm',
              getDiyHoverClassFor('navbar-brand', 'navbar'),
            ]"
            :style="getDiyStyleFor('navbar-brand', 'navbar')"
            @click="atmosphereMenuOpen = !atmosphereMenuOpen; viewMenuOpen = false; mobileMenuOpen = false"
          >
            <span
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-content shadow-sm"
            >
              <AppIcon :name="activeProfile.icon" size-class="h-4 w-4" :color-hex="effectiveAccentFg" />
            </span>
            <div class="min-w-0 leading-tight">
              <div class="flex items-center gap-1 text-xs sm:text-sm font-bold tracking-tight">
                <span class="truncate">{{ settings.siteTitle || 'AstroScope Navi' }}</span>
                <ChevronDown
                  class="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 opacity-60 transition-transform"
                  :class="{ 'rotate-180': atmosphereMenuOpen }"
                />
              </div>
              <div class="max-w-40 sm:max-w-44 truncate text-[10px] sm:text-[11px] opacity-70">
                {{ activeProfile.name }}
              </div>
            </div>
          </button>

          <div
            v-if="atmosphereMenuOpen"
            class="fixed inset-0 z-40"
            @click="atmosphereMenuOpen = false"
          />

          <ul
            v-if="atmosphereMenuOpen"
            class="menu absolute left-0 top-full z-50 mt-2 w-60 rounded-box border border-base-content/15 bg-base-100 p-2 shadow-2xl"
          >
            <li class="menu-title text-xs">{{ t.ambientMode }}</li>
            <li v-for="prof in profiles" :key="prof.id">
              <button
                type="button"
                :class="{ 'menu-active': activeProfile.id === prof.id }"
                @click="pickProfile(prof.id)"
              >
                <AppIcon :name="prof.icon" size-class="h-3.5 w-3.5" />
                <span class="truncate">{{ prof.name }}</span>
              </button>
            </li>
            <li>
              <button type="button" class="text-primary" @click="addNewProfile">
                <Plus class="h-3.5 w-3.5" />
                {{ t.drawer.newProfile }}
              </button>
            </li>
            <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
            <li>
              <button
                type="button"
                @click="settings.pureSearchMode = !settings.pureSearchMode; closeDropdown()"
              >
                <Search class="h-3.5 w-3.5" />
                {{ settings.pureSearchMode ? t.exitPureSearch : t.pureSearch }}
              </button>
            </li>
            <li>
              <button type="button" @click="emit('open-startup'); closeDropdown()">
                <Orbit class="h-3.5 w-3.5" />
                {{ t.drawer.showStartupNow }}
              </button>
            </li>
          </ul>
        </div>

        <!-- Standalone Circular Radar Search Button (~/radar-search SVG + accent gradient) -->
        <div
          v-if="!settings.pureSearchMode"
          class="shrink-0"
          :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
          :data-tip="`${t.searchAction} (/)`"
        >
          <button
            type="button"
            data-diy-id="radar-search"
            data-diy-group="navbar"
            :data-diy-label="settings.locale === 'zh' ? '雷达搜索按钮' : 'Radar Search Button'"
            :data-diy-group-label="settings.locale === 'zh' ? '顶部导航组件' : 'Top Navbar'"
            class="radar-search-btn flex h-10 w-10 cursor-pointer items-center justify-center rounded-full"
            :class="[
              { 'ring-2 ring-primary/50 ring-offset-2 ring-offset-transparent': searchOpen },
              getDiyHoverClassFor('radar-search', 'navbar'),
            ]"
            :style="getDiyStyleFor('radar-search', 'navbar')"
            :aria-label="t.searchAction"
            @click="searchOpen = !searchOpen"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="h-5 w-5">
              <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="m21 21-4.34-4.34" />
                <g transform="translate(1.4 1.4) scale(.8)">
                  <path d="M19.07 4.93A10 10 0 0 0 6.99 3.34" />
                  <path d="M4 6h.01" />
                  <path d="M2.29 9.62A10 10 0 1 0 21.31 8.35" />
                  <path d="M16.24 7.76A6 6 0 1 0 8.23 16.67" />
                  <path d="M12 18h.01" />
                  <path d="M17.99 11.66A6 6 0 0 1 15.77 16.67" />
                  <circle cx="12" cy="12" r="2" />
                  <path d="m13.41 10.59 5.66-5.66" />
                </g>
              </g>
            </svg>
          </button>
        </div>
      </div>

      <!-- Center: Centered Search Trigger Anchor (renders unified floating search panel) -->
      <div class="navbar-center hidden md:flex flex-1 justify-center px-3">
        <div
          v-if="searchOpen && !settings.pureSearchMode"
          class="fixed inset-x-0 top-3 z-50 mx-auto flex justify-center px-4 pointer-events-none"
        >
          <div class="w-full max-w-2xl pointer-events-auto">
            <SearchHub compact />
          </div>
        </div>
      </div>

      <!-- Right: View Switcher + Actions Pill -->
      <div class="navbar-end shrink-0 w-auto">
        <div
          data-diy-id="navbar-actions"
          data-diy-group="navbar"
          :data-diy-label="settings.locale === 'zh' ? '顶部操作胶囊' : 'Top Action Pill'"
          :data-diy-group-label="settings.locale === 'zh' ? '顶部导航组件' : 'Top Navbar'"
          class="flex items-center gap-0.5 sm:gap-1 rounded-full border px-1.5 py-1 backdrop-blur-xl transition-all"
          :class="[
            isScrolled
              ? 'border-base-content/15 bg-base-100/85 shadow-md'
              : 'border-base-content/12 bg-base-100/65 shadow-sm',
            getDiyHoverClassFor('navbar-actions', 'navbar'),
          ]"
          :style="getDiyStyleFor('navbar-actions', 'navbar')"
        >
        <!-- Desktop Actions (md and up) -->
        <div class="hidden md:flex items-center gap-1">
          <!-- Dual Category + Site View Switcher (with compatibility guard) -->
          <div v-if="!settings.pureSearchMode" class="relative">
            <div
              :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels && !viewMenuOpen }"
              :data-tip="currentViewSummary"
            >
              <button
                type="button"
                class="btn btn-ghost btn-sm relative z-50 rounded-full gap-1 px-2 hover:bg-base-content/10"
                :aria-label="currentViewSummary"
                @click="viewMenuOpen = !viewMenuOpen; atmosphereMenuOpen = false"
              >
                <component :is="currentViewIcon" class="h-4 w-4" />
                <span v-if="!settings.floatingIconLabels" class="hidden xl:inline text-xs">
                  {{ currentViewSummary }}
                </span>
                <ChevronDown
                  class="h-3 w-3 opacity-60 transition-transform"
                  :class="{ 'rotate-180': viewMenuOpen }"
                />
              </button>
            </div>

            <div
              v-if="viewMenuOpen"
              class="fixed inset-0 z-40"
              @click="viewMenuOpen = false"
            />

            <div
              v-if="viewMenuOpen"
              class="absolute right-0 top-full z-50 mt-2 w-64 space-y-2.5 rounded-2xl border border-base-content/15 bg-base-100 p-3 shadow-2xl"
            >
              <div>
                <div class="mb-1.5 flex items-center justify-between text-[11px] font-semibold opacity-70">
                  <span>{{ t.views.categoryLabel }}</span>
                  <span class="badge badge-ghost badge-xs">{{ t.views.categoryModes[settings.categoryViewMode] }}</span>
                </div>
                <div class="grid grid-cols-3 gap-1">
                  <button
                    v-for="cv in categoryViewOptions"
                    :key="cv.id"
                    type="button"
                    :disabled="!isViewComboAllowed(cv.id, settings.viewMode)"
                    :title="getViewComboBlockedReason(cv.id, settings.viewMode, settings.locale, 'category') || t.views.categoryModes[cv.id]"
                    class="btn btn-xs h-auto flex-col gap-1 py-2 border"
                    :class="
                      settings.categoryViewMode === cv.id
                        ? 'btn-primary border-primary shadow-xs'
                        : !isViewComboAllowed(cv.id, settings.viewMode)
                          ? 'btn-ghost border-base-content/10 opacity-35 cursor-not-allowed'
                          : 'btn-ghost border-base-content/10 hover:border-primary/40'
                    "
                    @click="selectCategoryView(cv.id)"
                  >
                    <component :is="!isViewComboAllowed(cv.id, settings.viewMode) ? Lock : cv.icon" class="h-3.5 w-3.5" />
                    <span class="text-[11px] leading-none">{{ t.views.categoryModes[cv.id] }}</span>
                  </button>
                </div>
              </div>

              <div class="border-t border-base-content/10 pt-2">
                <div class="mb-1.5 flex items-center justify-between text-[11px] font-semibold opacity-70">
                  <span>{{ t.views.siteLabel }}</span>
                  <span class="badge badge-ghost badge-xs">{{ t.views[settings.viewMode] }}</span>
                </div>
                <div class="grid grid-cols-3 gap-1">
                  <button
                    v-for="sv in siteViewOptions"
                    :key="sv.id"
                    type="button"
                    :disabled="!isViewComboAllowed(settings.categoryViewMode, sv.id)"
                    :title="getViewComboBlockedReason(settings.categoryViewMode, sv.id, settings.locale, 'site') || t.views[sv.id]"
                    class="btn btn-xs h-auto flex-col gap-1 py-2 border"
                    :class="
                      settings.viewMode === sv.id
                        ? 'btn-primary border-primary shadow-xs'
                        : !isViewComboAllowed(settings.categoryViewMode, sv.id)
                          ? 'btn-ghost border-base-content/10 opacity-35 cursor-not-allowed'
                          : 'btn-ghost border-base-content/10 hover:border-primary/40'
                    "
                    @click="selectSiteView(sv.id)"
                  >
                    <component :is="!isViewComboAllowed(settings.categoryViewMode, sv.id) ? Lock : sv.icon" class="h-3.5 w-3.5" />
                    <span class="text-[11px] leading-none">{{ t.views[sv.id] }}</span>
                  </button>
                </div>
              </div>

              <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <button
                  type="button"
                  class="btn btn-xs flex-1 gap-1"
                  :class="isCurrentViewDefault ? 'btn-primary btn-soft' : 'btn-ghost border border-base-content/15'"
                  @click="saveCurrentViewAsDefault"
                >
                  <Pin class="h-3 w-3" />
                  <span>
                    {{
                      isCurrentViewDefault
                        ? settings.locale === 'zh'
                          ? '当前已是默认视图'
                          : 'Current Default View'
                        : settings.locale === 'zh'
                          ? '设为默认视图'
                          : 'Set as Default View'
                    }}
                  </span>
                </button>
              </div>

              <p class="rounded-lg bg-base-200/70 px-2 py-1.5 text-[10.5px] leading-snug opacity-70">
                {{
                  settings.locale === 'zh'
                    ? '提示：类内「磁贴视图」仅支持搭配「单行列表」类视图；不可用搭配已自动禁用。'
                    : 'Tip: Tile site view only pairs with Single-Row List category view.'
                }}
              </p>
            </div>
          </div>

          <div
            :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
            :data-tip="t.addSite"
          >
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :class="settings.floatingIconLabels ? 'btn-circle' : 'rounded-full gap-1.5'"
              :aria-label="t.addSite"
              @click="emit('open-add-site')"
            >
              <Plus class="h-4 w-4" />
              <span v-if="!settings.floatingIconLabels" class="hidden lg:inline">{{ t.addSite }}</span>
            </button>
          </div>
          <div
            :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
            :data-tip="t.addCategory"
          >
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-circle hover:bg-base-content/10"
              :aria-label="t.addCategory"
              @click="emit('open-add-category')"
            >
              <FolderPlus class="h-4 w-4" />
            </button>
          </div>
          <div
            v-if="!isExtensionRuntime"
            :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
            :data-tip="settings.locale === 'zh' ? '安装浏览器扩展（自动同步设置）' : 'Install Browser Extension'"
          >
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-circle hover:bg-base-content/10 text-primary"
              :aria-label="settings.locale === 'zh' ? '安装浏览器扩展' : 'Install Browser Extension'"
              @click="emit('open-install-ext')"
            >
              <Puzzle class="h-4 w-4" />
            </button>
          </div>
          <div
            :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
            :data-tip="syncStatusTooltip"
          >
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-circle relative hover:bg-base-content/10"
              :aria-label="syncStatusTooltip"
              @click="($event.currentTarget as HTMLElement)?.blur(); emit('open-batch-import')"
            >
              <RefreshCw v-if="syncState === 'syncing'" class="h-4 w-4 animate-spin text-primary" />
              <CloudCheck v-else-if="syncState === 'synced'" class="h-4 w-4 text-success" />
              <CloudOff v-else-if="syncState === 'error'" class="h-4 w-4 text-error" />
              <Cloud v-else class="h-4 w-4" />
              <span
                v-if="cloudSync.autoSync && syncState === 'idle'"
                class="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-success ring-1 ring-base-100"
              />
            </button>
          </div>
          <div
            :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
            :data-tip="t.tools.button"
          >
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-circle hover:bg-base-content/10"
              :aria-label="t.tools.button"
              @click="emit('open-tools')"
            >
              <Wrench class="h-4 w-4" />
            </button>
          </div>
          <div
            :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
            :data-tip="settings.locale === 'zh' ? 'Switch to English' : '切换中文'"
          >
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-circle hover:bg-base-content/10"
              :aria-label="settings.locale === 'zh' ? 'Switch to English' : '切换中文'"
              @click="toggleLocale"
            >
              <Languages class="h-4 w-4" />
            </button>
          </div>
          <div
            :class="{ 'tooltip tooltip-bottom': settings.floatingIconLabels }"
            :data-tip="
              activeProfile.colorMode === 'system'
                ? t.drawer.modeSystem
                : activeProfile.colorMode === 'dark'
                  ? t.drawer.modeDark
                  : t.drawer.modeLight
            "
          >
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-circle hover:bg-base-content/10"
              :aria-label="
                activeProfile.colorMode === 'system'
                  ? t.drawer.modeSystem
                  : activeProfile.colorMode === 'dark'
                    ? t.drawer.modeDark
                    : t.drawer.modeLight
              "
              @click="cycleColorMode"
            >
              <component :is="modeIcon" class="h-4 w-4" />
            </button>
          </div>
          <!-- Page DIY Mode Toggle Button (Inspect-Element style icon) -->
          <div
            v-if="!settings.pureSearchMode"
            :class="{ 'tooltip tooltip-bottom tooltip-left': settings.floatingIconLabels }"
            :data-tip="t.diy.button"
          >
            <button
              type="button"
              data-diy-toggle="true"
              class="btn btn-sm btn-circle transition-all"
              :class="
                diyMode
                  ? 'btn-primary ring-2 ring-primary/45 ring-offset-1 ring-offset-transparent shadow-md'
                  : 'btn-ghost hover:bg-base-content/10'
              "
              :aria-label="t.diy.button"
              :aria-pressed="diyMode"
              @click="toggleDiyMode()"
            >
              <SquareMousePointer class="h-4 w-4" />
            </button>
          </div>
          <div
            :class="{ 'tooltip tooltip-bottom tooltip-left': settings.floatingIconLabels }"
            :data-tip="t.settings"
          >
            <button
              type="button"
              class="btn btn-ghost btn-sm btn-circle hover:bg-base-content/10"
              :aria-label="t.settings"
              @click="emit('open-settings')"
            >
              <Settings class="h-4 w-4" />
            </button>
          </div>
        </div>

        <!-- Mobile Vertical Collapsed Menu (< md, Vue-controlled for 100% reliable touch clicks) -->
        <div class="relative md:hidden">
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-circle hover:bg-base-content/10"
            :aria-label="settings.locale === 'zh' ? '打开菜单' : 'Open menu'"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <Menu class="h-4 w-4" />
          </button>

          <div
            v-if="mobileMenuOpen"
            class="fixed inset-0 z-40"
            @click="mobileMenuOpen = false"
          />

          <ul
            v-if="mobileMenuOpen"
            class="menu absolute right-0 top-full z-50 mt-2 w-60 rounded-box border border-base-content/15 bg-base-100 p-2 shadow-2xl"
          >
            <template v-if="!settings.pureSearchMode">
              <li class="menu-title text-[11px]">{{ t.views.categoryLabel }}</li>
              <li v-for="cv in categoryViewOptions" :key="`m-cat-${cv.id}`">
                <button
                  type="button"
                  :disabled="!isViewComboAllowed(cv.id, settings.viewMode)"
                  :class="{
                    'menu-active': settings.categoryViewMode === cv.id,
                    'opacity-40 cursor-not-allowed': !isViewComboAllowed(cv.id, settings.viewMode),
                  }"
                  @click="selectCategoryView(cv.id, true)"
                >
                  <component :is="!isViewComboAllowed(cv.id, settings.viewMode) ? Lock : cv.icon" class="h-4 w-4" />
                  <span>{{ t.views.categoryModes[cv.id] }}</span>
                </button>
              </li>
              <li class="menu-title text-[11px] mt-1">{{ t.views.siteLabel }}</li>
              <li v-for="sv in siteViewOptions" :key="`m-site-${sv.id}`">
                <button
                  type="button"
                  :disabled="!isViewComboAllowed(settings.categoryViewMode, sv.id)"
                  :class="{
                    'menu-active': settings.viewMode === sv.id,
                    'opacity-40 cursor-not-allowed': !isViewComboAllowed(settings.categoryViewMode, sv.id),
                  }"
                  @click="selectSiteView(sv.id, true)"
                >
                  <component :is="!isViewComboAllowed(settings.categoryViewMode, sv.id) ? Lock : sv.icon" class="h-4 w-4" />
                  <span>{{ t.views[sv.id] }}</span>
                </button>
              </li>
              <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
              <li>
                <button
                  type="button"
                  data-diy-toggle="true"
                  :class="{ 'text-primary font-semibold': diyMode }"
                  @click="mobileMenuOpen = false; toggleDiyMode()"
                >
                  <SquareMousePointer class="h-4 w-4" />
                  {{ diyMode ? t.diy.exit : t.diy.button }}
                </button>
              </li>
              <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
            </template>

            <li>
              <button type="button" @click="mobileMenuOpen = false; emit('open-add-site')">
                <Plus class="h-4 w-4" /> {{ t.addSite }}
              </button>
            </li>
            <li>
              <button type="button" @click="mobileMenuOpen = false; emit('open-add-category')">
                <FolderPlus class="h-4 w-4" /> {{ t.addCategory }}
              </button>
            </li>
            <li v-if="!isExtensionRuntime">
              <button type="button" class="text-primary" @click="mobileMenuOpen = false; emit('open-install-ext')">
                <Puzzle class="h-4 w-4" />
                {{ settings.locale === 'zh' ? '安装浏览器扩展' : 'Install Extension' }}
              </button>
            </li>
            <li>
              <button type="button" @click="mobileMenuOpen = false; emit('open-batch-import')">
                <Cloud class="h-4 w-4" /> {{ t.batchImport }}
              </button>
            </li>
            <li>
              <button type="button" @click="mobileMenuOpen = false; emit('open-tools')">
                <Wrench class="h-4 w-4" /> {{ t.tools.button }}
              </button>
            </li>
            <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
            <li>
              <button type="button" @click="toggleLocale(); mobileMenuOpen = false">
                <Languages class="h-4 w-4" />
                {{ settings.locale === 'zh' ? 'English' : '简体中文' }}
              </button>
            </li>
            <li>
              <button type="button" @click="cycleColorMode(); mobileMenuOpen = false">
                <component :is="modeIcon" class="h-4 w-4" />
                {{
                  activeProfile.colorMode === 'system'
                    ? t.drawer.modeSystem
                    : activeProfile.colorMode === 'dark'
                      ? t.drawer.modeDark
                      : t.drawer.modeLight
                }}
              </button>
            </li>
            <li>
              <button type="button" @click="mobileMenuOpen = false; emit('open-settings')">
                <Settings class="h-4 w-4" /> {{ t.settings }}
              </button>
            </li>
          </ul>
        </div>
        </div>
      </div>
    </div>

    <!-- Mobile Centered Search Bar Row -->
    <div
      v-if="searchOpen && !settings.pureSearchMode"
      class="px-3 pb-3 md:hidden"
    >
      <SearchHub compact />
    </div>
  </header>
</template>
