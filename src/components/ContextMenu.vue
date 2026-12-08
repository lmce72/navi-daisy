<script setup lang="ts">
import {
  Check,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Cloud,
  Copy,
  ExternalLink,
  Folder,
  FolderInput,
  FolderPlus,
  FolderTree,
  Grid2x2,
  Image,
  LayoutGrid,
  LayoutList,
  Lock,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Pin,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Settings,
  Settings2,
  SlidersHorizontal,
  SquareMousePointer,
  Sun,
  Table2,
  Trash2,
  Type,
  Wrench,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { CategoryViewMode, NavCategory, NavItem, SettingsSectionId, ViewMode } from '../types/navigation'
import { getViewComboBlockedReason, isViewComboAllowed } from '../utils/viewModes'

const emit = defineEmits<{
  (e: 'open-add-site', categoryId?: string): void
  (e: 'open-edit-site', item: NavItem): void
  (e: 'open-add-category'): void
  (e: 'open-edit-category', category: NavCategory): void
  (e: 'open-batch-import'): void
  (e: 'open-tools'): void
  (e: 'open-settings', section?: SettingsSectionId): void
  (e: 'open-install-ext'): void
}>()

const {
  categories,
  sortedCategories,
  items,
  settings,
  activeProfile,
  searchOpen,
  isExtensionRuntime,
  t,
  recordVisit,
  togglePin,
  deleteItem,
  moveItemToSubcategory,
  addSubcategory,
  toggleCategoryCollapse,
  setAllCategoriesCollapsed,
  setCategoryViewMode,
  setViewMode,
  isCurrentViewDefault,
  saveCurrentViewAsDefault,
  diyMode,
  toggleDiyMode,
  updateActiveProfile,
  syncBidirectional,
  pushToast,
} = useNavigationStore()

const isZh = computed(() => settings.value.locale === 'zh')

const visible = ref(false)
const posX = ref(0)
const posY = ref(0)
const menuRef = ref<HTMLElement | null>(null)
const targetSiteId = ref<string | null>(null)
const targetCatId = ref<string | null>(null)

const targetSite = computed<NavItem | null>(() =>
  targetSiteId.value ? items.value.find((i) => i.id === targetSiteId.value) ?? null : null,
)
const targetCategory = computed<NavCategory | null>(() =>
  targetCatId.value ? categories.value.find((c) => c.id === targetCatId.value) ?? null : null,
)

const categoryViewOptions: Array<{ id: CategoryViewMode; icon: typeof Folder }> = [
  { id: 'icon', icon: Folder },
  { id: 'tile', icon: Table2 },
  { id: 'list', icon: LayoutList },
]

const viewOptions: Array<{ id: ViewMode; icon: typeof LayoutGrid }> = [
  { id: 'tile', icon: LayoutGrid },
  { id: 'icon', icon: Grid2x2 },
  { id: 'list', icon: LayoutList },
]

const modeIcon = computed(() => {
  if (activeProfile.value.colorMode === 'system') return Monitor
  return activeProfile.value.colorMode === 'dark' ? Moon : Sun
})

const modeLabel = computed(() => {
  if (activeProfile.value.colorMode === 'system') return t.value.drawer.modeSystem
  return activeProfile.value.colorMode === 'dark' ? t.value.drawer.modeDark : t.value.drawer.modeLight
})

const settingsSubmenuOpen = ref(false)
const moveSubmenuOpen = ref(false)
const moveTriggerRef = ref<HTMLElement | null>(null)
const moveSubmenuRef = ref<HTMLElement | null>(null)
const settingsTriggerRef = ref<HTMLElement | null>(null)
const settingsSubmenuRef = ref<HTMLElement | null>(null)
const moveSubmenuStyle = ref<Record<string, string>>({ visibility: 'hidden' })
const settingsSubmenuStyle = ref<Record<string, string>>({ visibility: 'hidden' })
let moveCloseTimer: number | null = null
let settingsCloseTimer: number | null = null

const targetSiteCategory = computed(() =>
  targetSite.value
    ? categories.value.find((c) => c.id === targetSite.value?.categoryId) ?? null
    : null,
)

function clearSubmenuTimers() {
  if (moveCloseTimer !== null) {
    window.clearTimeout(moveCloseTimer)
    moveCloseTimer = null
  }
  if (settingsCloseTimer !== null) {
    window.clearTimeout(settingsCloseTimer)
    settingsCloseTimer = null
  }
}

function computeCascadingStyle(
  triggerEl: HTMLElement | null,
  panelEl: HTMLElement | null,
  fallbackW = 244,
): Record<string, string> {
  if (typeof window === 'undefined') return { visibility: 'visible' }
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight
  const pad = 10
  const maxW = Math.max(180, vw - pad * 2)
  const menuRect = menuRef.value?.getBoundingClientRect()
  const triggerRect = triggerEl?.getBoundingClientRect()
  const panelW = Math.min(panelEl?.offsetWidth || fallbackW, maxW)
  const maxH = Math.max(180, Math.min(vh - pad * 2, Math.round(vh * 0.72)))
  const panelH = Math.min(panelEl?.scrollHeight || panelEl?.offsetHeight || 280, maxH)

  let left: number
  if (menuRect) {
    const rightSide = menuRect.right + 4
    const leftSide = menuRect.left - panelW - 4
    if (rightSide + panelW <= vw - pad) {
      left = rightSide
    } else if (leftSide >= pad) {
      left = leftSide
    } else {
      // Narrow/mobile screen: clamp cleanly inside viewport
      left = Math.max(pad, Math.min(menuRect.left + 12, vw - panelW - pad))
    }
  } else {
    left = Math.max(pad, Math.min(posX.value, vw - panelW - pad))
  }

  const desiredTop = triggerRect ? triggerRect.top - 6 : posY.value
  const top = Math.max(pad, Math.min(desiredTop, vh - panelH - pad))

  return {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    maxHeight: `${maxH}px`,
    maxWidth: `${Math.round(maxW)}px`,
    visibility: 'visible',
  }
}

async function openMoveSubmenu() {
  if (moveCloseTimer !== null) {
    window.clearTimeout(moveCloseTimer)
    moveCloseTimer = null
  }
  settingsSubmenuOpen.value = false
  moveSubmenuOpen.value = true
  await nextTick()
  moveSubmenuStyle.value = computeCascadingStyle(moveTriggerRef.value, moveSubmenuRef.value, 248)
}

function scheduleCloseMoveSubmenu() {
  if (moveCloseTimer !== null) window.clearTimeout(moveCloseTimer)
  moveCloseTimer = window.setTimeout(() => {
    moveSubmenuOpen.value = false
    moveCloseTimer = null
  }, 150)
}

function cancelCloseMoveSubmenu() {
  if (moveCloseTimer !== null) {
    window.clearTimeout(moveCloseTimer)
    moveCloseTimer = null
  }
}

function quickMoveTargetSite(categoryId: string, subcategoryId?: string) {
  if (!targetSite.value) return
  moveItemToSubcategory(targetSite.value.id, categoryId, subcategoryId)
  closeMenu()
}

function promptAddSubcategoryForTarget() {
  if (!targetCategory.value) return
  const catId = targetCategory.value.id
  closeMenu()
  const name = window.prompt(
    isZh.value ? '输入新二级分类名称：' : 'Enter new subcategory name:',
  )
  if (name && name.trim()) {
    addSubcategory(catId, name.trim())
  }
}

const settingsQuickLinks: Array<{
  id: SettingsSectionId
  icon: typeof Palette
  zh: string
  en: string
}> = [
  { id: 'theme', icon: Palette, zh: '主题与外观', en: 'Theme & Appearance' },
  { id: 'background', icon: Image, zh: '背景与卡片材质', en: 'Background & Surface' },
  { id: 'layout', icon: LayoutGrid, zh: '视图与排版布局', en: 'Views & Grid Layout' },
  { id: 'typography', icon: Type, zh: '缩放、图标与字体', en: 'Scale, Icons & Fonts' },
  { id: 'modules', icon: SlidersHorizontal, zh: '首页组件与顶栏按钮', en: 'Widgets & Top Bar' },
  { id: 'searchAi', icon: Search, zh: '搜索引擎与 AI 接口', en: 'Search & AI API' },
  { id: 'general', icon: Settings2, zh: '通用、扩展与重置', en: 'General & Reset' },
]

async function openSettingsSubmenu() {
  if (settingsCloseTimer !== null) {
    window.clearTimeout(settingsCloseTimer)
    settingsCloseTimer = null
  }
  moveSubmenuOpen.value = false
  settingsSubmenuOpen.value = true
  await nextTick()
  settingsSubmenuStyle.value = computeCascadingStyle(
    settingsTriggerRef.value,
    settingsSubmenuRef.value,
    228,
  )
}

function scheduleCloseSettingsSubmenu() {
  if (settingsCloseTimer !== null) window.clearTimeout(settingsCloseTimer)
  settingsCloseTimer = window.setTimeout(() => {
    settingsSubmenuOpen.value = false
    settingsCloseTimer = null
  }, 150)
}

function cancelCloseSettingsSubmenu() {
  if (settingsCloseTimer !== null) {
    window.clearTimeout(settingsCloseTimer)
    settingsCloseTimer = null
  }
}

function jumpToSettings(section?: SettingsSectionId) {
  emit('open-settings', section)
  closeMenu()
}

function closeMenu() {
  clearSubmenuTimers()
  visible.value = false
  settingsSubmenuOpen.value = false
  moveSubmenuOpen.value = false
}

function isEditableTarget(el: HTMLElement | null): boolean {
  if (!el) return false
  return Boolean(
    el.closest('input, textarea, select, [contenteditable="true"], .md-board, .modal-box'),
  )
}

async function onContextMenu(e: MouseEvent) {
  // Preserve native menu when holding Shift or right-clicking editable/modal areas
  if (e.shiftKey) return
  const el = e.target as HTMLElement | null
  if (isEditableTarget(el)) return

  e.preventDefault()

  clearSubmenuTimers()
  moveSubmenuOpen.value = false
  settingsSubmenuOpen.value = false

  const siteEl = el?.closest<HTMLElement>('[data-ctx-site-id]')
  const catEl = el?.closest<HTMLElement>('[data-ctx-cat-id]')
  targetSiteId.value = siteEl?.dataset.ctxSiteId || null
  targetCatId.value = !targetSiteId.value ? catEl?.dataset.ctxCatId || null : null

  posX.value = e.clientX
  posY.value = e.clientY
  visible.value = true

  await nextTick()
  const menuEl = menuRef.value
  if (!menuEl) return
  const rect = menuEl.getBoundingClientRect()
  const pad = 10
  let x = e.clientX
  let y = e.clientY
  if (x + rect.width + pad > window.innerWidth) {
    x = Math.max(pad, window.innerWidth - rect.width - pad)
  }
  if (y + rect.height + pad > window.innerHeight) {
    y = Math.max(pad, window.innerHeight - rect.height - pad)
  }
  posX.value = x
  posY.value = y
}

function onGlobalPointerDown(e: MouseEvent) {
  if (!visible.value) return
  const target = e.target as Node
  if (
    (menuRef.value && menuRef.value.contains(target)) ||
    (moveSubmenuRef.value && moveSubmenuRef.value.contains(target)) ||
    (settingsSubmenuRef.value && settingsSubmenuRef.value.contains(target))
  ) {
    return
  }
  closeMenu()
}

function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && visible.value) {
    e.stopImmediatePropagation()
    closeMenu()
  }
}

async function copySiteUrl(item: NavItem) {
  closeMenu()
  try {
    await navigator.clipboard.writeText(item.url)
    pushToast(isZh.value ? `已复制链接：${item.title}` : `Copied URL: ${item.title}`, 'success')
  } catch {
    pushToast(isZh.value ? '复制失败' : 'Copy failed', 'warning')
  }
}

function cycleColorMode() {
  const order = ['system', 'light', 'dark'] as const
  const idx = order.indexOf(activeProfile.value.colorMode)
  const next = order[(idx + 1) % order.length]!
  updateActiveProfile({ colorMode: next })
  closeMenu()
}

function triggerSync() {
  closeMenu()
  void syncBidirectional()
}

onMounted(() => {
  window.addEventListener('contextmenu', onContextMenu)
  window.addEventListener('mousedown', onGlobalPointerDown)
  window.addEventListener('keydown', onGlobalKeydown, true)
  window.addEventListener('scroll', closeMenu, { passive: true })
  window.addEventListener('resize', closeMenu, { passive: true })
})

onBeforeUnmount(() => {
  clearSubmenuTimers()
  window.removeEventListener('contextmenu', onContextMenu)
  window.removeEventListener('mousedown', onGlobalPointerDown)
  window.removeEventListener('keydown', onGlobalKeydown, true)
  window.removeEventListener('scroll', closeMenu)
  window.removeEventListener('resize', closeMenu)
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-120 ease-out"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-90 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="visible"
        ref="menuRef"
        role="menu"
        class="fixed z-[1000] w-64 max-w-[calc(100vw-24px)] origin-top-left rounded-2xl border border-base-content/15 bg-base-100/95 p-1.5 text-base-content shadow-2xl backdrop-blur-xl"
        :style="{ left: `${posX}px`, top: `${posY}px` }"
        @contextmenu.prevent
      >
        <!-- Mode 1: Site Item Context Menu -->
        <template v-if="targetSite">
          <div class="px-2.5 py-1.5 text-xs font-semibold opacity-60 truncate border-b border-base-content/10 mb-1">
            {{ targetSite.title }}
          </div>
          <ul class="menu menu-sm w-full p-0 gap-0.5">
            <li>
              <button type="button" @click="recordVisit(targetSite); closeMenu()">
                <ExternalLink class="h-3.5 w-3.5 text-primary" />
                <span>{{ isZh ? '新标签页打开' : 'Open in New Tab' }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="copySiteUrl(targetSite)">
                <Copy class="h-3.5 w-3.5" />
                <span>{{ isZh ? '复制网址' : 'Copy URL' }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="togglePin(targetSite.id); closeMenu()">
                <Pin class="h-3.5 w-3.5" :class="{ 'text-primary': targetSite.pinned }" />
                <span>{{ targetSite.pinned ? (isZh ? '取消置顶' : 'Unpin') : (isZh ? '固定置顶' : 'Pin') }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="emit('open-edit-site', targetSite); closeMenu()">
                <Pencil class="h-3.5 w-3.5" />
                <span>{{ t.editSite }}</span>
              </button>
            </li>
            <!-- Move Site to Category / Subcategory Trigger -->
            <li
              ref="moveTriggerRef"
              @mouseenter="openMoveSubmenu"
              @mouseleave="scheduleCloseMoveSubmenu"
            >
              <button
                type="button"
                class="flex items-center justify-between"
                :class="moveSubmenuOpen ? 'bg-base-content/10' : ''"
                @click.stop="openMoveSubmenu"
              >
                <span class="flex items-center gap-2">
                  <FolderInput class="h-3.5 w-3.5 text-primary" />
                  <span>{{ isZh ? '移动到分类 / 子分类' : 'Move to Category / Sub' }}</span>
                </span>
                <ChevronRight class="h-3.5 w-3.5 opacity-55" />
              </button>
            </li>
            <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
            <li>
              <button
                type="button"
                class="text-error hover:bg-error/15"
                @click="deleteItem(targetSite.id); closeMenu()"
              >
                <Trash2 class="h-3.5 w-3.5" />
                <span>{{ isZh ? '删除站点' : 'Delete Site' }}</span>
              </button>
            </li>
          </ul>
        </template>

        <!-- Mode 2: Category Context Menu -->
        <template v-else-if="targetCategory">
          <div class="px-2.5 py-1.5 text-xs font-semibold opacity-60 truncate border-b border-base-content/10 mb-1">
            {{ targetCategory.name }}
          </div>
          <ul class="menu menu-sm w-full p-0 gap-0.5">
            <li>
              <button type="button" @click="emit('open-add-site', targetCategory.id); closeMenu()">
                <Plus class="h-3.5 w-3.5 text-primary" />
                <span>{{ isZh ? '在此分类添加站点' : 'Add Site Here' }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="promptAddSubcategoryForTarget">
                <FolderTree class="h-3.5 w-3.5 text-primary" />
                <span>{{ isZh ? '新建二级分类' : 'Add Subcategory' }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="emit('open-edit-category', targetCategory); closeMenu()">
                <Pencil class="h-3.5 w-3.5" />
                <span>{{ t.editCategory }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="toggleCategoryCollapse(targetCategory.id); closeMenu()">
                <ChevronsUpDown v-if="targetCategory.collapsed" class="h-3.5 w-3.5" />
                <ChevronsDownUp v-else class="h-3.5 w-3.5" />
                <span>
                  {{
                    targetCategory.collapsed
                      ? isZh ? '展开此分类' : 'Expand Category'
                      : isZh ? '收起此分类' : 'Collapse Category'
                  }}
                </span>
              </button>
            </li>
            <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
            <li>
              <button type="button" @click="setAllCategoriesCollapsed(false); closeMenu()">
                <ChevronsUpDown class="h-3.5 w-3.5 opacity-70" />
                <span>{{ isZh ? '展开全部分类' : 'Expand All' }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="setAllCategoriesCollapsed(true); closeMenu()">
                <ChevronsDownUp class="h-3.5 w-3.5 opacity-70" />
                <span>{{ isZh ? '收起全部分类' : 'Collapse All' }}</span>
              </button>
            </li>
          </ul>
        </template>

        <!-- Mode 3: Global Workspace Context Menu -->
        <template v-else>
          <!-- Quick View Switcher Strip (Category + Site with compatibility guard) -->
          <div class="mb-1.5 space-y-1 rounded-xl bg-base-200/75 p-1.5">
            <div class="flex items-center gap-1">
              <span class="w-9 shrink-0 px-1 text-xs font-semibold opacity-65">
                {{ isZh ? '分类' : 'Cat' }}
              </span>
              <button
                v-for="cv in categoryViewOptions"
                :key="cv.id"
                type="button"
                :disabled="!isViewComboAllowed(cv.id, settings.viewMode)"
                class="btn btn-xs flex-1 border-0"
                :class="
                  settings.categoryViewMode === cv.id
                    ? 'btn-primary shadow-xs'
                    : !isViewComboAllowed(cv.id, settings.viewMode)
                      ? 'btn-ghost opacity-30 cursor-not-allowed'
                      : 'btn-ghost opacity-75 hover:opacity-100'
                "
                :title="getViewComboBlockedReason(cv.id, settings.viewMode, settings.locale, 'category') || t.views.categoryModes[cv.id]"
                @click="setCategoryViewMode(cv.id) && closeMenu()"
              >
                <component :is="!isViewComboAllowed(cv.id, settings.viewMode) ? Lock : cv.icon" class="h-3.5 w-3.5" />
              </button>
            </div>
            <div class="flex items-center gap-1">
              <span class="w-9 shrink-0 px-1 text-xs font-semibold opacity-65">
                {{ isZh ? '网址' : 'Site' }}
              </span>
              <button
                v-for="v in viewOptions"
                :key="v.id"
                type="button"
                :disabled="!isViewComboAllowed(settings.categoryViewMode, v.id)"
                class="btn btn-xs flex-1 border-0"
                :class="
                  settings.viewMode === v.id
                    ? 'btn-primary shadow-xs'
                    : !isViewComboAllowed(settings.categoryViewMode, v.id)
                      ? 'btn-ghost opacity-30 cursor-not-allowed'
                      : 'btn-ghost opacity-75 hover:opacity-100'
                "
                :title="getViewComboBlockedReason(settings.categoryViewMode, v.id, settings.locale, 'site') || t.views[v.id]"
                @click="setViewMode(v.id) && closeMenu()"
              >
                <component :is="!isViewComboAllowed(settings.categoryViewMode, v.id) ? Lock : v.icon" class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <ul class="menu menu-sm w-full p-0 gap-0.5">
            <li>
              <button
                type="button"
                :class="{ 'text-primary font-medium': isCurrentViewDefault }"
                @click="saveCurrentViewAsDefault(); closeMenu()"
              >
                <Pin class="h-3.5 w-3.5 text-primary" />
                <span class="flex-1">
                  {{
                    isCurrentViewDefault
                      ? isZh
                        ? '当前已是默认视图'
                        : 'Current Default View'
                      : isZh
                        ? '将当前视图设为默认'
                        : 'Set Current View as Default'
                  }}
                </span>
              </button>
            </li>
            <li>
              <button type="button" data-diy-toggle="true" @click="toggleDiyMode(); closeMenu()">
                <SquareMousePointer class="h-3.5 w-3.5 text-primary" />
                <span>{{ diyMode ? t.diy.exit : t.diy.button }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="searchOpen = true; closeMenu()">
                <Search class="h-3.5 w-3.5 text-primary" />
                <span class="flex-1">{{ t.searchAction }}</span>
                <kbd class="kbd kbd-xs opacity-60">/</kbd>
              </button>
            </li>
            <li>
              <button type="button" @click="emit('open-add-site'); closeMenu()">
                <Plus class="h-3.5 w-3.5 text-primary" />
                <span>{{ t.addSite }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="emit('open-add-category'); closeMenu()">
                <FolderPlus class="h-3.5 w-3.5" />
                <span>{{ t.addCategory }}</span>
              </button>
            </li>
            <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
            <li>
              <button type="button" @click="triggerSync">
                <RefreshCw class="h-3.5 w-3.5 text-primary" />
                <span>{{ isZh ? '立即双向云同步' : 'Sync Now' }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="emit('open-batch-import'); closeMenu()">
                <Cloud class="h-3.5 w-3.5" />
                <span>{{ t.batchImport }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="cycleColorMode">
                <component :is="modeIcon" class="h-3.5 w-3.5" />
                <span>{{ isZh ? `切换模式（${modeLabel}）` : `Mode (${modeLabel})` }}</span>
              </button>
            </li>
            <li>
              <button type="button" @click="emit('open-tools'); closeMenu()">
                <Wrench class="h-3.5 w-3.5" />
                <span>{{ t.tools.button }}</span>
              </button>
            </li>
            <li v-if="!isExtensionRuntime">
              <button type="button" @click="emit('open-install-ext'); closeMenu()">
                <Puzzle class="h-3.5 w-3.5 text-primary" />
                <span>{{ isZh ? '安装浏览器扩展' : 'Install Extension' }}</span>
              </button>
            </li>
            <li role="separator" class="my-1 mx-1 h-px bg-base-content/12 pointer-events-none" />
            <li
              ref="settingsTriggerRef"
              @mouseenter="openSettingsSubmenu"
              @mouseleave="scheduleCloseSettingsSubmenu"
            >
              <button
                type="button"
                class="flex items-center justify-between"
                :class="settingsSubmenuOpen ? 'bg-base-content/10' : ''"
                @click="jumpToSettings()"
              >
                <span class="flex items-center gap-2">
                  <Settings class="h-3.5 w-3.5" />
                  <span>{{ t.settings }}</span>
                </span>
                <ChevronRight class="h-3.5 w-3.5 opacity-55" />
              </button>
            </li>
          </ul>
          <div class="mt-1 px-2 pt-1 text-xs opacity-45 border-t border-base-content/10 text-center">
            {{ isZh ? '按住 Shift + 右键打开浏览器原菜单' : 'Shift + Right-click for browser menu' }}
          </div>
        </template>
      </div>
    </Transition>

    <!-- Detached Cascading Submenu: Move Site to Category / Subcategory (outside .menu li to prevent flex corruption) -->
    <div
      v-if="visible && moveSubmenuOpen && targetSite"
      ref="moveSubmenuRef"
      class="fixed z-[1001] flex w-64 flex-col gap-0.5 overflow-y-auto rounded-2xl border border-base-content/15 bg-base-100/98 p-1.5 text-xs text-base-content shadow-2xl backdrop-blur-2xl"
      :style="moveSubmenuStyle"
      @mouseenter="cancelCloseMoveSubmenu"
      @mouseleave="scheduleCloseMoveSubmenu"
      @contextmenu.prevent
    >
      <template v-if="targetSiteCategory && (targetSiteCategory.subcategories?.length || 0) > 0">
        <div class="px-2.5 py-1 text-xs font-semibold opacity-60">
          {{ isZh ? `当前类「${targetSiteCategory.name}」二级分类` : `${targetSiteCategory.name} Subcategories` }}
        </div>
        <button
          type="button"
          class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-base-content/8"
          :class="!targetSite.subcategoryId ? 'bg-primary/12 text-primary font-medium' : ''"
          @click="quickMoveTargetSite(targetSiteCategory.id, undefined)"
        >
          <span class="truncate">{{ isZh ? '主分类（未分组）' : 'Main (Ungrouped)' }}</span>
          <Check v-if="!targetSite.subcategoryId" class="h-3.5 w-3.5 shrink-0" />
        </button>
        <button
          v-for="sub in targetSiteCategory.subcategories"
          :key="`cur-sub-${sub.id}`"
          type="button"
          class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-base-content/8"
          :class="targetSite.subcategoryId === sub.id ? 'bg-primary/12 text-primary font-medium' : ''"
          @click="quickMoveTargetSite(targetSiteCategory.id, sub.id)"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <FolderTree class="h-3.5 w-3.5 shrink-0 text-primary/80" />
            <span class="truncate">{{ sub.name }}</span>
          </span>
          <Check v-if="targetSite.subcategoryId === sub.id" class="h-3.5 w-3.5 shrink-0" />
        </button>
        <div class="my-1.5 h-px bg-base-content/10" />
      </template>

      <div class="px-2.5 py-1 text-xs font-semibold opacity-60">
        {{ isZh ? '全部分类' : 'All Categories' }}
      </div>
      <template v-for="cat in sortedCategories" :key="`mv-cat-${cat.id}`">
        <button
          type="button"
          class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-base-content/8"
          :class="targetSite.categoryId === cat.id && !targetSite.subcategoryId ? 'bg-primary/12 text-primary font-medium' : ''"
          @click="quickMoveTargetSite(cat.id, undefined)"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <Folder class="h-3.5 w-3.5 shrink-0 opacity-75" />
            <span class="truncate">{{ cat.name }}</span>
          </span>
          <Check v-if="targetSite.categoryId === cat.id && !targetSite.subcategoryId" class="h-3.5 w-3.5 shrink-0" />
        </button>
        <button
          v-for="sub in cat.subcategories || []"
          :key="`mv-sub-${cat.id}-${sub.id}`"
          type="button"
          class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl pl-6 pr-2.5 py-1 text-left opacity-85 transition-colors hover:bg-base-content/8 hover:opacity-100"
          :class="targetSite.categoryId === cat.id && targetSite.subcategoryId === sub.id ? 'bg-primary/12 text-primary font-medium opacity-100' : ''"
          @click="quickMoveTargetSite(cat.id, sub.id)"
        >
          <span class="flex min-w-0 items-center gap-1.5">
            <FolderTree class="h-3 w-3 shrink-0 text-primary/75" />
            <span class="truncate">{{ sub.name }}</span>
          </span>
          <Check v-if="targetSite.categoryId === cat.id && targetSite.subcategoryId === sub.id" class="h-3.5 w-3.5 shrink-0" />
        </button>
      </template>
    </div>

    <!-- Detached Cascading Submenu: Settings Quick Jump -->
    <div
      v-if="visible && settingsSubmenuOpen"
      ref="settingsSubmenuRef"
      class="fixed z-[1001] flex w-56 flex-col gap-0.5 overflow-y-auto rounded-2xl border border-base-content/15 bg-base-100/98 p-1.5 text-xs text-base-content shadow-2xl backdrop-blur-2xl"
      :style="settingsSubmenuStyle"
      @mouseenter="cancelCloseSettingsSubmenu"
      @mouseleave="scheduleCloseSettingsSubmenu"
      @contextmenu.prevent
    >
      <button
        v-for="sec in settingsQuickLinks"
        :key="sec.id"
        type="button"
        class="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-base-content/8"
        @click="jumpToSettings(sec.id)"
      >
        <component :is="sec.icon" class="h-3.5 w-3.5 shrink-0 text-primary" />
        <span class="truncate">{{ isZh ? sec.zh : sec.en }}</span>
      </button>
    </div>
  </Teleport>
</template>
