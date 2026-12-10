<script setup lang="ts">
import CardActionPill from './CardActionPill.vue'
import {
  ArrowDownAZ,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  ExternalLink,
  Flame,
  Folder,
  FolderInput,
  FolderTree,
  Globe,
  Grid2x2,
  GripVertical,
  LayoutGrid,
  LayoutList,
  Lock,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  Table2,
  Tag,
  Trash2,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { CategoryViewMode, NavCategory, NavItem, SortMode, ViewMode } from '../types/navigation'
import {
  computeFloatingStyle,
  getNavbarHeightPx,
  observeResizeSafe,
  type FloatingStyle,
} from '../utils/floatingPosition'
import { parseIconSpec } from '../utils/iconStyle'
import { getViewComboBlockedReason, isViewComboAllowed } from '../utils/viewModes'
import AppIcon from './AppIcon.vue'
import SiteIcon from './SiteIcon.vue'

function iconBgStyle(icon?: string): Record<string, string> | undefined {
  const bg = parseIconSpec(icon).bg
  return bg ? { backgroundColor: bg } : undefined
}

function siteIconBoxClass(icon?: string): string {
  if (parseIconSpec(icon).bg) return 'border border-base-content/10 shadow-xs'
  if (settings.value.iconBoxStyle === 'frameless') return 'border-transparent bg-transparent shadow-none'
  if (settings.value.iconBoxStyle === 'light-pad') return 'border border-black/10 bg-white/85 shadow-xs'
  return 'border border-base-content/10 bg-base-100 shadow-sm'
}

const mobileCatMenuId = ref<string | null>(null)
const sortMenuOpen = ref(false)
const tagMenuOpen = ref(false)
const layoutMenuOpen = ref(false)
const compactMenuTab = ref<'filter' | 'layout'>('layout')
const tagSearchQuery = ref('')
const toolbarRef = ref<HTMLElement | null>(null)
const toolbarWidthPx = ref(1200)
let toolbarRo: ResizeObserver | null = null

const isCompactToolbar = computed(() => {
  const rootPx =
    typeof window !== 'undefined'
      ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      : 16
  return toolbarWidthPx.value / rootPx < 48
})

const isVeryNarrowToolbar = computed(() => toolbarWidthPx.value < 440)

// Per-category page index for Multi-Row Tile Fixed-Height Pagination
const catTilePages = reactive<Record<string, number>>({})

const categoryTileFixedHeightPx = computed(() =>
  Math.min(560, Math.max(160, Math.round(Number(settings.value.categoryTileFixedHeight) || 280))),
)

function categoryTilePageSizeFor(catId: string): number {
  const fixedH = categoryTileFixedHeightPx.value
  const cat = sortedCategories.value.find((c) => c.id === catId)
  const subStripH = (cat?.subcategories?.length || 0) > 0 || quickAddSubCatId.value === catId ? 30 : 0
  // Reserve header (~34px), divider (~12px), optional subcategory pill strip (~30px), card vertical padding (~32px), and pager footer (~32px)
  const availH = Math.max(56, fixedH - 114 - subStripH)
  if (settings.value.viewMode === 'icon') {
    const manualIconCols = Math.min(12, Math.max(0, Math.round(Number(settings.value.navIconCols) || 0)))
    const cols = manualIconCols > 0 ? manualIconCols : settings.value.floatingIconLabels ? 4 : 3
    const rowH = settings.value.floatingIconLabels ? 56 : 74
    const rows = Math.max(1, Math.floor(availH / rowH))
    return rows * cols
  }
  // List view inside tile card: ~36px per row
  return Math.max(1, Math.floor(availH / 38))
}

const manualNavIconCols = computed(() => {
  const raw = Number(settings.value.navIconCols) || 0
  return raw > 0 ? Math.min(12, Math.max(2, Math.round(raw))) : 0
})

const navIconGridStyle = computed<Record<string, string> | undefined>(() => {
  if (manualNavIconCols.value <= 0) return undefined
  return {
    gridTemplateColumns: `repeat(${manualNavIconCols.value}, minmax(0, 1fr))`,
  }
})

function adjustNavIconCols(delta: number) {
  const base = manualNavIconCols.value > 0 ? manualNavIconCols.value : settings.value.categoryViewMode === 'tile' ? 4 : 8
  settings.value.navIconCols = Math.min(12, Math.max(2, base + delta))
}

function resetAutoNavIconCols() {
  settings.value.navIconCols = 0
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

const currentNavViewIcon = computed(
  () => siteViewOptions.find((v) => v.id === settings.value.viewMode)?.icon ?? LayoutGrid,
)

function categoryTileTotalPages(catId: string): number {
  if (!settings.value.categoryTileUniformHeight) return 1
  const total = visibleItemsForCategory(catId).length
  if (total === 0) return 1
  return Math.max(1, Math.ceil(total / categoryTilePageSizeFor(catId)))
}

function categoryTileCurrentPage(catId: string): number {
  const max = categoryTileTotalPages(catId)
  const cur = catTilePages[catId] || 1
  return Math.min(Math.max(1, cur), max)
}

function setCategoryTilePage(catId: string, page: number) {
  const max = categoryTileTotalPages(catId)
  catTilePages[catId] = Math.min(Math.max(1, page), max)
}

function commitCategoryTilePageInput(catId: string, e: Event) {
  const input = e.target as HTMLInputElement
  const parsed = parseInt(input.value.trim(), 10)
  const max = categoryTileTotalPages(catId)
  if (!Number.isNaN(parsed)) {
    const clamped = Math.min(Math.max(1, parsed), max)
    catTilePages[catId] = clamped
    input.value = String(clamped)
  } else {
    input.value = String(categoryTileCurrentPage(catId))
  }
}

function pagedCategoryTileItems(catId: string): NavItem[] {
  const all = visibleItemsForCategory(catId)
  if (!settings.value.categoryTileUniformHeight) return all
  const size = categoryTilePageSizeFor(catId)
  const page = categoryTileCurrentPage(catId)
  const start = (page - 1) * size
  return all.slice(start, start + size)
}

function categoryTileCardStyle(cat: NavCategory) {
  const diy = getDiyStyleFor(`cat:${cat.id}`, 'category-cards') || {}
  if (settings.value.categoryTileUniformHeight && !cat.collapsed) {
    return {
      ...diy,
      height: `${categoryTileFixedHeightPx.value}px`,
    }
  }
  return diy
}

// Reactive viewport width for true shortest-column flexible Masonry (never leaves trailing empty columns!)
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1280)

function onViewportResize() {
  viewportWidth.value = window.innerWidth
}

const activeNavCols = computed(() => {
  const desktop = Math.min(5, Math.max(2, Math.round(Number(settings.value.navGridColsDesktop) || 4)))
  const mobile = Math.min(2, Math.max(1, Math.round(Number(settings.value.navGridColsMobile) || 1)))
  if (viewportWidth.value < 768) return mobile
  if (viewportWidth.value < 1024) return Math.min(desktop, 3)
  return desktop
})

function estimateCatCardHeight(cat: NavCategory): number {
  if (cat.collapsed) return 68
  const subStripH = (cat.subcategories?.length || 0) > 0 ? 30 : 0
  const count = visibleItemsForCategory(cat.id).length
  if (count === 0) return 126 + subStripH
  if (settings.value.viewMode === 'icon') {
    const cols = manualNavIconCols.value > 0 ? manualNavIconCols.value : settings.value.floatingIconLabels ? 4 : 3
    const rowH = settings.value.floatingIconLabels ? 56 : 74
    const rows = Math.ceil(count / Math.max(1, cols))
    return 86 + subStripH + rows * rowH
  }
  return 86 + subStripH + count * 38
}

const masonryColumns = computed<NavCategory[][]>(() => {
  const colCount = Math.max(1, activeNavCols.value)
  const cols: NavCategory[][] = Array.from({ length: colCount }, () => [])
  const heights: number[] = Array.from({ length: colCount }, () => 0)

  for (const cat of sortedCategories.value) {
    let bestIdx = 0
    for (let i = 1; i < colCount; i++) {
      if (heights[i]! < heights[bestIdx]!) {
        bestIdx = i
      }
    }
    cols[bestIdx]!.push(cat)
    heights[bestIdx]! += estimateCatCardHeight(cat) + 16
  }
  return cols
})

const tileBuckets = computed<NavCategory[][]>(() => {
  if (settings.value.categoryTileUniformHeight) {
    return [sortedCategories.value]
  }
  return masonryColumns.value
})

// Active category selected in Category Icon View
const activeIconCatId = ref<string | null>(null)

const emit = defineEmits<{
  (e: 'add-site', categoryId: string, subcategoryId?: string): void
  (e: 'edit-site', item: NavItem): void
  (e: 'edit-category', category: NavCategory): void
}>()

const {
  sortedCategories,
  items,
  settings,
  surfaceClass,
  searchQuery,
  activeTagFilter,
  allTags,
  t,
  itemsForCategory,
  recordVisit,
  togglePin,
  updateItem,
  deleteItem,
  batchDeleteItems,
  batchMoveItems,
  reorderItem,
  reorderCategory,
  moveItemToSubcategory,
  addSubcategory,
  toggleCategoryCollapse,
  setAllCategoriesCollapsed,
  setCategoryViewMode,
  setViewMode,
  isCurrentViewDefault,
  saveCurrentViewAsDefault,
  setSortMode,
  getDiyStyleFor,
  getDiyHoverClassFor,
} = useNavigationStore()

const isZh = computed(() => settings.value.locale === 'zh')

// ============================================================================
// Secondary Subcategories (类内二级分类) — Filter, Quick Add & Drag-to-Assign
// ============================================================================
const activeSubByCat = reactive<Record<string, string>>({})
const dragOverSubKey = ref<string | null>(null)
const quickAddSubCatId = ref<string | null>(null)
const quickAddSubName = ref('')

function validSubIdsFor(catId: string): Set<string> {
  const cat = sortedCategories.value.find((c) => c.id === catId)
  return new Set((cat?.subcategories || []).map((s) => s.id))
}

function visibleItemsForCategory(catId: string): NavItem[] {
  const all = itemsForCategory(catId)
  // During active search, never hide matching results behind an inactive subcategory tab
  if (searchQuery.value.trim()) return all
  const activeSub = activeSubByCat[catId] || ''
  if (!activeSub) return all
  const validIds = validSubIdsFor(catId)
  if (activeSub === '__ungrouped__') {
    return all.filter((i) => !i.subcategoryId || !validIds.has(i.subcategoryId))
  }
  if (!validIds.has(activeSub)) return all
  return all.filter((i) => i.subcategoryId === activeSub)
}

// Keep activeSubByCat clean when subcategories are deleted or ungrouped items become empty
watch(
  [sortedCategories, items, activeTagFilter],
  () => {
    for (const catId of Object.keys(activeSubByCat)) {
      const activeSub = activeSubByCat[catId]
      if (!activeSub) continue
      const cat = sortedCategories.value.find((c) => c.id === catId)
      if (!cat) {
        delete activeSubByCat[catId]
        continue
      }
      if (activeSub === '__ungrouped__') {
        if (ungroupedItemCount(catId) === 0) {
          delete activeSubByCat[catId]
        }
      } else if (!validSubIdsFor(catId).has(activeSub)) {
        delete activeSubByCat[catId]
      }
    }
  },
  { deep: true },
)

function subItemCount(catId: string, subId: string): number {
  return itemsForCategory(catId).filter((i) => i.subcategoryId === subId).length
}

function ungroupedItemCount(catId: string): number {
  const validIds = validSubIdsFor(catId)
  return itemsForCategory(catId).filter((i) => !i.subcategoryId || !validIds.has(i.subcategoryId))
    .length
}

function selectSubcategoryTab(catId: string, subId: string) {
  activeSubByCat[catId] = subId
  catTilePages[catId] = 1
}

function activeSubIdForAdd(catId: string): string | undefined {
  const cur = activeSubByCat[catId]
  if (!cur || cur === '__ungrouped__') return undefined
  return validSubIdsFor(catId).has(cur) ? cur : undefined
}

function startQuickAddSub(catId: string) {
  if (quickAddSubCatId.value === catId) {
    quickAddSubCatId.value = null
    quickAddSubName.value = ''
    return
  }
  quickAddSubCatId.value = catId
  quickAddSubName.value = ''
}

function submitQuickAddSub(catId: string) {
  const trimmed = quickAddSubName.value.trim()
  if (!trimmed) {
    quickAddSubCatId.value = null
    return
  }
  const created = addSubcategory(catId, trimmed)
  if (created) {
    selectSubcategoryTab(catId, created.id)
  }
  quickAddSubCatId.value = null
  quickAddSubName.value = ''
}

function onSubPillDragOver(catId: string, subId: string, e: DragEvent) {
  if (!draggedItemId.value) return
  e.stopPropagation()
  e.preventDefault()
  dragOverCatId.value = null
  dragOverSubKey.value = `${catId}:${subId}`
}

function onSubPillDragLeave(catId: string, subId: string, e: DragEvent) {
  const current = e.currentTarget as HTMLElement | null
  const related = e.relatedTarget as Node | null
  if (current && related && current.contains(related)) return
  if (dragOverSubKey.value === `${catId}:${subId}`) {
    dragOverSubKey.value = null
  }
}

function onSubPillDrop(catId: string, subId: string, e: DragEvent) {
  e.stopPropagation()
  e.preventDefault()
  const raw = e.dataTransfer?.getData('text/plain') || ''
  const src = draggedItemId.value || (raw.startsWith('item:') ? raw.slice(5) : raw)
  if (src) {
    const targetSub = subId === '__ungrouped__' ? undefined : subId
    if (selectionMode.value && selectedIds.value.has(src) && selectedIds.value.size > 0) {
      batchMoveItems(Array.from(selectedIds.value), catId, targetSub)
      selectedIds.value = new Set()
    } else {
      moveItemToSubcategory(src, catId, targetSub)
    }
  }
  onDragEnd()
}

// Keep activeIconCatId valid when categories change or entering category icon view
watch(
  [() => settings.value.categoryViewMode, sortedCategories],
  ([catMode, cats]) => {
    if (catMode === 'icon') {
      if (activeIconCatId.value && !cats.some((c) => c.id === activeIconCatId.value)) {
        activeIconCatId.value = cats[0]?.id ?? null
      } else if (!activeIconCatId.value && cats.length > 0) {
        activeIconCatId.value = cats[0]!.id
      }
    }
  },
  { immediate: true },
)

const activeIconCategory = computed<NavCategory | null>(() => {
  if (!activeIconCatId.value) return null
  return sortedCategories.value.find((c) => c.id === activeIconCatId.value) ?? null
})

function toggleIconCategory(catId: string) {
  activeIconCatId.value = activeIconCatId.value === catId ? null : catId
}

const filteredTags = computed(() => {
  const q = tagSearchQuery.value.trim().toLowerCase()
  if (!q) return allTags.value
  return allTags.value.filter((entry) => entry.tag.toLowerCase().includes(q))
})

const sortBtnRef = ref<HTMLElement | null>(null)
const tagBtnRef = ref<HTMLElement | null>(null)
const layoutBtnRef = ref<HTMLElement | null>(null)
const sortPanelRef = ref<HTMLElement | null>(null)
const tagPanelRef = ref<HTMLElement | null>(null)
const layoutPanelRef = ref<HTMLElement | null>(null)
const toolbarMenuPos = ref<FloatingStyle>({
  top: '72px',
  left: '12px',
  maxHeight: '80vh',
  maxWidth: 'calc(100vw - 24px)',
  visibility: 'hidden',
})
let toolbarMenuRo: ResizeObserver | null = null

function updateToolbarMenuPos() {
  if (sortMenuOpen.value && sortPanelRef.value) {
    toolbarMenuPos.value = computeFloatingStyle(sortBtnRef.value, sortPanelRef.value, {
      preferAlign: 'start',
      preferSide: 'bottom',
      gap: 8,
      margin: 12,
    })
  } else if (tagMenuOpen.value && tagPanelRef.value) {
    toolbarMenuPos.value = computeFloatingStyle(tagBtnRef.value, tagPanelRef.value, {
      preferAlign: 'start',
      preferSide: 'bottom',
      gap: 8,
      margin: 12,
    })
  } else if (layoutMenuOpen.value && layoutPanelRef.value) {
    toolbarMenuPos.value = computeFloatingStyle(layoutBtnRef.value, layoutPanelRef.value, {
      preferAlign: 'end',
      preferSide: 'bottom',
      gap: 8,
      margin: 12,
    })
  }
}

watch([sortMenuOpen, tagMenuOpen, layoutMenuOpen], ([sOpen, tOpen, lOpen]) => {
  toolbarMenuRo?.disconnect()
  toolbarMenuRo = null
  if (sOpen || tOpen || lOpen) {
    toolbarMenuPos.value = { ...toolbarMenuPos.value, visibility: 'hidden' }
    nextTick(() => {
      updateToolbarMenuPos()
      requestAnimationFrame(updateToolbarMenuPos)
      const activePanel = sOpen
        ? sortPanelRef.value
        : tOpen
          ? tagPanelRef.value
          : layoutPanelRef.value
      if (activePanel) {
        toolbarMenuRo = observeResizeSafe(activePanel, updateToolbarMenuPos)
      }
    })
  }
})

function closeToolbarMenus() {
  sortMenuOpen.value = false
  tagMenuOpen.value = false
  layoutMenuOpen.value = false
}

function onGlobalPointerDown(e: MouseEvent) {
  if (!sortMenuOpen.value && !tagMenuOpen.value && !layoutMenuOpen.value) return
  const target = e.target as Node
  if (
    toolbarRef.value?.contains(target) ||
    sortPanelRef.value?.contains(target) ||
    tagPanelRef.value?.contains(target) ||
    layoutPanelRef.value?.contains(target)
  ) {
    return
  }
  closeToolbarMenus()
}

function onToolbarKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (sortMenuOpen.value || tagMenuOpen.value || layoutMenuOpen.value) {
      closeToolbarMenus()
    }
    if (batchMoveOpen.value) {
      batchMoveOpen.value = false
    }
  }
}

const isNavBarStuck = ref(false)

function updateNavBarStuck() {
  if (typeof window === 'undefined' || !toolbarRef.value) {
    isNavBarStuck.value = false
    return
  }
  const stickyTopPx = getNavbarHeightPx() + 4
  isNavBarStuck.value =
    window.scrollY > 16 && toolbarRef.value.getBoundingClientRect().top <= stickyTopPx + 3
}

function syncToolbarWidth() {
  if (toolbarRef.value) {
    toolbarWidthPx.value = toolbarRef.value.clientWidth
  }
}

watch(
  () => [settings.value.uiScale, settings.value.fontSize, settings.value.categoryViewMode],
  () => {
    nextTick(() => {
      syncToolbarWidth()
      updateNavBarStuck()
    })
  },
)

onMounted(() => {
  window.addEventListener('mousedown', onGlobalPointerDown)
  window.addEventListener('keydown', onToolbarKeydown)
  window.addEventListener('resize', onViewportResize, { passive: true })
  window.addEventListener('resize', updateToolbarMenuPos, { passive: true })
  window.addEventListener('scroll', updateToolbarMenuPos, { passive: true })
  window.addEventListener('resize', updateBatchMovePos, { passive: true })
  window.addEventListener('scroll', updateBatchMovePos, { passive: true })
  window.addEventListener('resize', updateNavBarStuck, { passive: true })
  window.addEventListener('scroll', updateNavBarStuck, { passive: true })
  onViewportResize()
  syncToolbarWidth()
  updateNavBarStuck()
  if (toolbarRef.value) {
    toolbarRo = observeResizeSafe(toolbarRef.value, () => {
      syncToolbarWidth()
      updateNavBarStuck()
    })
  }
})

onBeforeUnmount(() => {
  toolbarRo?.disconnect()
  toolbarMenuRo?.disconnect()
  batchMoveRo?.disconnect()
  window.removeEventListener('mousedown', onGlobalPointerDown)
  window.removeEventListener('keydown', onToolbarKeydown)
  window.removeEventListener('resize', onViewportResize)
  window.removeEventListener('resize', updateToolbarMenuPos)
  window.removeEventListener('scroll', updateToolbarMenuPos)
  window.removeEventListener('resize', updateBatchMovePos)
  window.removeEventListener('scroll', updateBatchMovePos)
  window.removeEventListener('resize', updateNavBarStuck)
  window.removeEventListener('scroll', updateNavBarStuck)
})

const selectionMode = ref(false)
const selectedIds = ref<Set<string>>(new Set())

// Prune deleted/removed items from selectedIds so batch counter stays accurate
watch(
  items,
  (list) => {
    if (selectedIds.value.size === 0) return
    const existing = new Set(list.map((i) => i.id))
    let changed = false
    const next = new Set<string>()
    for (const id of selectedIds.value) {
      if (existing.has(id)) next.add(id)
      else changed = true
    }
    if (changed) selectedIds.value = next
  },
  { deep: false },
)

function toggleSelectionMode() {
  selectionMode.value = !selectionMode.value
  if (!selectionMode.value) {
    selectedIds.value = new Set()
    batchMoveOpen.value = false
  }
}

function isSelected(id: string): boolean {
  return selectedIds.value.has(id)
}

function toggleSelect(id: string) {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function isCategoryAllSelected(categoryId: string): boolean {
  const list = visibleItemsForCategory(categoryId)
  return list.length > 0 && list.every((i) => selectedIds.value.has(i.id))
}

function toggleSelectCategory(categoryId: string) {
  const list = visibleItemsForCategory(categoryId)
  if (list.length === 0) return
  const next = new Set(selectedIds.value)
  const allSelected = list.every((i) => next.has(i.id))
  for (const item of list) {
    if (allSelected) next.delete(item.id)
    else next.add(item.id)
  }
  selectedIds.value = next
}

function clearSelection() {
  selectedIds.value = new Set()
}

const batchMoveOpen = ref(false)
const batchMoveBtnRef = ref<HTMLElement | null>(null)
const batchMovePanelRef = ref<HTMLElement | null>(null)
const batchMovePos = ref<FloatingStyle>({
  top: '72px',
  left: '12px',
  maxHeight: '75vh',
  maxWidth: 'calc(100vw - 24px)',
  visibility: 'hidden',
})
let batchMoveRo: ResizeObserver | null = null

function updateBatchMovePos() {
  if (!batchMoveOpen.value || !batchMovePanelRef.value) return
  batchMovePos.value = computeFloatingStyle(batchMoveBtnRef.value, batchMovePanelRef.value, {
    preferAlign: 'end',
    preferSide: 'bottom',
    gap: 8,
    margin: 12,
  })
}

watch(batchMoveOpen, (isOpen) => {
  batchMoveRo?.disconnect()
  batchMoveRo = null
  if (isOpen) {
    batchMovePos.value = { ...batchMovePos.value, visibility: 'hidden' }
    nextTick(() => {
      updateBatchMovePos()
      requestAnimationFrame(updateBatchMovePos)
      if (batchMovePanelRef.value) {
        batchMoveRo = observeResizeSafe(batchMovePanelRef.value, updateBatchMovePos)
      }
    })
  }
})

function toggleBatchMoveMenu() {
  batchMoveOpen.value = !batchMoveOpen.value
}

function applyBatchMove(categoryId: string, subcategoryId?: string) {
  const ids = Array.from(selectedIds.value)
  if (ids.length === 0) return
  batchMoveItems(ids, categoryId, subcategoryId)
  selectedIds.value = new Set()
  batchMoveOpen.value = false
}

function confirmBatchDelete() {
  const ids = Array.from(selectedIds.value)
  if (ids.length === 0) return
  batchDeleteItems(ids)
  selectedIds.value = new Set()
}

function handleItemPrimaryClick(item: NavItem) {
  if (selectionMode.value) {
    toggleSelect(item.id)
  } else {
    recordVisit(item)
  }
}

const draggedItemId = ref<string | null>(null)
const dragOverItemId = ref<string | null>(null)
const draggedCatId = ref<string | null>(null)
const dragOverCatId = ref<string | null>(null)

const inlineEditId = ref<string | null>(null)
const inlineDraft = reactive({
  title: '',
  url: '',
  description: '',
})

function startInlineEdit(item: NavItem) {
  inlineEditId.value = item.id
  inlineDraft.title = item.title
  inlineDraft.url = item.url
  inlineDraft.description = item.description
}

function saveInlineEdit(item: NavItem) {
  if (!inlineDraft.url.trim()) return
  updateItem(item.id, {
    title: inlineDraft.title.trim() || item.title,
    url: inlineDraft.url.trim(),
    description: inlineDraft.description.trim(),
  })
  inlineEditId.value = null
}

function cancelInlineEdit() {
  inlineEditId.value = null
}

const sortOptions: Array<{ id: SortMode; icon: typeof ArrowUpDown }> = [
  { id: 'manual', icon: GripVertical },
  { id: 'name', icon: ArrowDownAZ },
  { id: 'frequency', icon: Flame },
  { id: 'recent', icon: Clock },
]

const currentSortIcon = computed(
  () => sortOptions.find((opt) => opt.id === settings.value.sortMode)?.icon ?? ArrowUpDown,
)

function onDragStart(item: NavItem, e: DragEvent) {
  const canDragItem =
    (settings.value.sortMode === 'manual' && !selectionMode.value) ||
    (selectionMode.value && selectedIds.value.has(item.id))
  if (!canDragItem) {
    e.preventDefault()
    return
  }
  e.stopPropagation()
  draggedCatId.value = null
  draggedItemId.value = item.id
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', `item:${item.id}`)
  }
}

function onDragOver(item: NavItem, e: DragEvent) {
  if (!draggedItemId.value) return
  const isBatchDrag = selectionMode.value && selectedIds.value.has(draggedItemId.value)
  if (settings.value.sortMode !== 'manual' && !isBatchDrag) return
  e.stopPropagation()
  e.preventDefault()
  dragOverItemId.value = item.id
  dragOverCatId.value = null
}

function onDrop(target: NavItem, e: DragEvent) {
  if (!draggedItemId.value) return
  e.stopPropagation()
  e.preventDefault()
  const raw = e.dataTransfer?.getData('text/plain') || ''
  const sourceId = draggedItemId.value || (raw.startsWith('item:') ? raw.slice(5) : raw)
  if (sourceId) {
    if (selectionMode.value && selectedIds.value.has(sourceId) && selectedIds.value.size > 0) {
      batchMoveItems(Array.from(selectedIds.value), target.categoryId, target.subcategoryId)
      selectedIds.value = new Set()
    } else if (settings.value.sortMode === 'manual' && sourceId !== target.id) {
      reorderItem(sourceId, target.id)
    }
  }
  onDragEnd()
}

function onDragEnd() {
  draggedItemId.value = null
  dragOverItemId.value = null
  draggedCatId.value = null
  dragOverCatId.value = null
  dragOverSubKey.value = null
}

function onCategoryDragStart(cat: NavCategory, e: DragEvent) {
  if (settings.value.sortMode !== 'manual' || selectionMode.value) {
    e.preventDefault()
    return
  }
  const target = e.target as HTMLElement | null
  if (draggedItemId.value || target?.closest('input, textarea, select')) {
    return
  }
  draggedCatId.value = cat.id
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', `cat:${cat.id}`)
  }
}

function onCategoryDragOver(cat: NavCategory, e: DragEvent) {
  if (!draggedCatId.value && !draggedItemId.value) return
  if (draggedCatId.value && (settings.value.sortMode !== 'manual' || selectionMode.value)) return
  if (draggedCatId.value === cat.id) return
  e.preventDefault()
  dragOverCatId.value = cat.id
}

function onCategoryDragLeave(cat: NavCategory, e: DragEvent) {
  const current = e.currentTarget as HTMLElement | null
  const related = e.relatedTarget as Node | null
  if (current && related && current.contains(related)) return
  if (dragOverCatId.value === cat.id) {
    dragOverCatId.value = null
  }
}

function onCategoryDrop(targetCat: NavCategory, e: DragEvent) {
  if (!draggedCatId.value && !draggedItemId.value) return
  e.preventDefault()
  const raw = e.dataTransfer?.getData('text/plain') || ''
  const srcCatId = draggedCatId.value || (raw.startsWith('cat:') ? raw.slice(4) : '')
  if (srcCatId && srcCatId !== targetCat.id && settings.value.sortMode === 'manual' && !selectionMode.value) {
    reorderCategory(srcCatId, targetCat.id)
  } else {
    const srcItemId = draggedItemId.value || (raw.startsWith('item:') ? raw.slice(5) : '')
    if (srcItemId) {
      const activeTab = activeSubByCat[targetCat.id] || ''
      const targetSub = activeSubIdForAdd(targetCat.id)
      if (selectionMode.value && selectedIds.value.has(srcItemId) && selectedIds.value.size > 0) {
        const ids = Array.from(selectedIds.value)
        // If dropping on same category while viewing "All", only move items from OTHER categories (never strip subcategoryId accidentally)
        const idsToMove = !activeTab
          ? ids.filter((id) => items.value.find((it) => it.id === id)?.categoryId !== targetCat.id)
          : ids
        if (idsToMove.length > 0) {
          batchMoveItems(idsToMove, targetCat.id, targetSub)
          selectedIds.value = new Set()
        }
      } else {
        const srcItem = items.value.find((it) => it.id === srcItemId)
        // Dropping an item onto empty whitespace of its own category while on "All" is a no-op (use "未分组" pill to ungroup)
        if (srcItem && srcItem.categoryId === targetCat.id && !activeTab) {
          onDragEnd()
          return
        }
        moveItemToSubcategory(srcItemId, targetCat.id, targetSub)
      }
    }
  }
  onDragEnd()
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
</script>

<template>
  <section class="space-y-4">
    <!-- Single-Row Sticky Floating Toolbar: Auto-collapses cleanly on narrow/mobile viewports to stay strictly 1 row -->
    <div
      ref="toolbarRef"
      data-diy-id="nav-toolbar"
      data-diy-group="toolbar"
      :data-diy-label="isZh ? '导航索引工具栏' : 'Navigation Index Bar'"
      :data-diy-group-label="isZh ? '工具栏' : 'Toolbar'"
      class="sticky rounded-2xl border border-base-content/10 px-3 py-1.5 shadow-sm transition-all duration-300"
      :class="[
        surfaceClass,
        isNavBarStuck ? 'sticky-bar-elevated' : '',
        sortMenuOpen || tagMenuOpen || layoutMenuOpen ? 'z-[59]' : 'z-20',
        getDiyHoverClassFor('nav-toolbar', 'toolbar'),
      ]"
      :style="[
        getDiyStyleFor('nav-toolbar', 'toolbar'),
        { top: 'calc(var(--navbar-height, 4.5rem) + 4px)' },
      ]"
    >
      <div class="flex flex-nowrap items-center justify-between gap-2 min-w-0">
        <!-- Left: Globe Icon + Navigation Index Title (+ inline Sort & Tags on wide viewports) -->
        <div class="flex min-w-0 flex-nowrap items-center gap-1.5">
          <div class="mr-0.5 flex shrink-0 items-center gap-2 whitespace-nowrap">
            <Globe class="h-4 w-4 shrink-0 text-primary" />
            <span class="text-sm font-semibold tracking-tight leading-normal">
              {{ isZh ? '导航索引' : 'Navigation Index' }}
            </span>
          </div>

          <template v-if="!isCompactToolbar">
            <span class="h-4 w-px shrink-0 bg-base-content/15 mx-0.5" />

            <!-- 1. Sort Dropdown -->
            <div class="relative shrink-0">
              <button
                ref="sortBtnRef"
                type="button"
                class="btn btn-xs h-7 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/75 px-2.5 font-medium hover:border-primary/40 whitespace-nowrap"
                :class="{ 'border-primary/50 bg-primary/15 text-primary': sortMenuOpen }"
                @click="sortMenuOpen = !sortMenuOpen; tagMenuOpen = false; layoutMenuOpen = false"
              >
                <component :is="currentSortIcon" class="h-3.5 w-3.5 shrink-0" />
                <span>{{ t.sort[settings.sortMode] }}</span>
                <ChevronDown
                  class="h-3 w-3 opacity-65 transition-transform"
                  :class="{ 'rotate-180': sortMenuOpen }"
                />
              </button>

              <Teleport to="body">
                <div v-if="sortMenuOpen" class="fixed inset-0 z-[58]" @click="sortMenuOpen = false" />

                <ul
                  v-if="sortMenuOpen"
                  ref="sortPanelRef"
                  class="menu fixed z-[60] w-48 flex-nowrap max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl border border-base-content/15 bg-base-100/98 p-1.5 text-base-content shadow-2xl backdrop-blur-2xl"
                  :style="toolbarMenuPos"
                  @click.stop
                >
                  <li class="menu-title px-2 py-1 text-xs">{{ t.sort.label }}</li>
                  <li v-for="opt in sortOptions" :key="opt.id">
                    <button
                      type="button"
                      :class="{ 'menu-active': settings.sortMode === opt.id }"
                      @click="setSortMode(opt.id); sortMenuOpen = false"
                    >
                      <component :is="opt.icon" class="h-3.5 w-3.5" />
                      <span class="flex-1 text-xs">{{ t.sort[opt.id] }}</span>
                      <Check v-if="settings.sortMode === opt.id" class="h-3.5 w-3.5" />
                    </button>
                  </li>
                </ul>
              </Teleport>
            </div>

            <!-- 2. Tag Filter Dropdown -->
            <div v-if="allTags.length > 0" class="relative flex shrink-0 items-center">
              <button
                ref="tagBtnRef"
                type="button"
                class="btn btn-xs h-7 gap-1.5 rounded-xl border px-2.5 font-medium whitespace-nowrap"
                :class="
                  activeTagFilter
                    ? 'btn-primary border-primary shadow-xs'
                    : tagMenuOpen
                      ? 'border-primary/50 bg-primary/15 text-primary'
                      : 'border-base-content/10 bg-base-200/75 hover:border-primary/40'
                "
                @click="tagMenuOpen = !tagMenuOpen; sortMenuOpen = false; layoutMenuOpen = false"
              >
                <Tag class="h-3.5 w-3.5 shrink-0" />
                <span class="max-w-28 truncate">
                  {{ activeTagFilter ? `#${activeTagFilter}` : (isZh ? '标签筛选' : 'Tags') }}
                </span>
                <span
                  v-if="!activeTagFilter"
                  class="badge badge-ghost badge-xs"
                >
                  {{ allTags.length }}
                </span>
                <ChevronDown
                  class="h-3 w-3 opacity-65 transition-transform"
                  :class="{ 'rotate-180': tagMenuOpen }"
                />
              </button>

              <button
                v-if="activeTagFilter"
                type="button"
                class="btn btn-ghost btn-xs btn-circle ml-0.5 h-6 w-6 min-h-0 opacity-70 hover:opacity-100"
                :title="isZh ? '清除标签筛选' : 'Clear tag filter'"
                @click="activeTagFilter = ''"
              >
                <X class="h-3.5 w-3.5" />
              </button>

              <Teleport to="body">
                <div v-if="tagMenuOpen" class="fixed inset-0 z-[58]" @click="tagMenuOpen = false" />

                <div
                  v-if="tagMenuOpen"
                  ref="tagPanelRef"
                  class="fixed z-[60] w-72 max-w-[calc(100vw-24px)] overflow-y-auto space-y-2 rounded-2xl border border-base-content/15 bg-base-100/98 p-2.5 text-base-content shadow-2xl backdrop-blur-2xl"
                  :style="toolbarMenuPos"
                  @click.stop
                >
                  <label
                    v-if="allTags.length > 6"
                    class="input input-bordered input-xs flex w-full items-center gap-1.5 px-2.5"
                  >
                    <Search class="h-3.5 w-3.5 shrink-0 opacity-60" />
                    <input
                      v-model="tagSearchQuery"
                      type="text"
                      class="min-w-0 grow bg-transparent text-xs outline-none"
                      :placeholder="isZh ? '筛选标签…' : 'Filter tags…'"
                    />
                    <button
                      v-if="tagSearchQuery"
                      type="button"
                      class="btn btn-ghost btn-xs btn-circle h-4 w-4 min-h-0 opacity-60 hover:opacity-100"
                      @click="tagSearchQuery = ''"
                    >
                      <X class="h-3 w-3" />
                    </button>
                  </label>

                  <div class="max-h-60 overflow-y-auto flex flex-wrap gap-1.5 pr-0.5">
                    <button
                      type="button"
                      class="btn btn-xs rounded-full"
                      :class="!activeTagFilter ? 'btn-primary' : 'btn-ghost bg-base-200/75'"
                      @click="activeTagFilter = ''; tagMenuOpen = false"
                    >
                      {{ isZh ? '全部' : 'All' }}
                    </button>
                    <button
                      v-for="entry in filteredTags"
                      :key="entry.tag"
                      type="button"
                      class="btn btn-xs rounded-full gap-1"
                      :class="activeTagFilter === entry.tag ? 'btn-primary' : 'btn-ghost bg-base-200/75'"
                      @click="activeTagFilter = activeTagFilter === entry.tag ? '' : entry.tag; tagMenuOpen = false"
                    >
                      <span>#{{ entry.tag }}</span>
                      <span class="opacity-65 text-xs">{{ entry.count }}</span>
                    </button>
                  </div>
                </div>
              </Teleport>
            </div>

            <span
              v-if="settings.sortMode === 'manual'"
              class="hidden 2xl:inline-flex items-center gap-1 text-xs opacity-65 ml-1 truncate"
            >
              <GripVertical class="h-3.5 w-3.5 shrink-0" />
              <span class="truncate">{{ t.sort.dragHint }}</span>
            </span>
          </template>
        </div>

        <!-- Right: Unified View & Layout Popover (or Consolidated Tools Popover on Narrow/Mobile) + Batch Edit -->
        <div class="flex shrink-0 flex-nowrap items-center gap-1.5">
          <!-- Active Tag Pill on medium-narrow widths when compact toolbar is active -->
          <button
            v-if="isCompactToolbar && activeTagFilter && !isVeryNarrowToolbar"
            type="button"
            class="btn btn-primary btn-xs h-7 max-w-28 gap-1 rounded-xl px-2"
            :title="isZh ? '点击清除标签筛选' : 'Click to clear tag filter'"
            @click="activeTagFilter = ''"
          >
            <span class="truncate">#{{ activeTagFilter }}</span>
            <X class="h-3 w-3 shrink-0" />
          </button>

          <!-- Unified View & Layout (wide) / Consolidated Filter & Layout (narrow/mobile) Popover -->
          <div class="relative shrink-0">
            <button
              ref="layoutBtnRef"
              type="button"
              class="btn btn-xs h-7 gap-1.5 rounded-xl whitespace-nowrap"
              :class="
                layoutMenuOpen
                  ? 'btn-primary'
                  : isCompactToolbar && activeTagFilter
                    ? 'btn-primary btn-soft border border-primary/40'
                    : 'btn-ghost bg-base-200/75'
              "
              :title="
                isCompactToolbar
                  ? isZh ? '筛选、排序与视图排版' : 'Filter, sort & layout'
                  : isZh ? '导航视图与排版设置' : 'Navigation view & layout'
              "
              @click="layoutMenuOpen = !layoutMenuOpen; sortMenuOpen = false; tagMenuOpen = false"
            >
              <component :is="isCompactToolbar ? SlidersHorizontal : currentNavViewIcon" class="h-3.5 w-3.5 shrink-0" />
              <span>
                {{
                  isCompactToolbar
                    ? isVeryNarrowToolbar
                      ? isZh ? '选项' : 'Options'
                      : isZh ? '筛选与排版' : 'View & Filter'
                    : isZh ? '视图排版' : 'View & Layout'
                }}
              </span>
              <span
                v-if="isCompactToolbar && activeTagFilter && isVeryNarrowToolbar"
                class="h-1.5 w-1.5 rounded-full bg-primary"
              />
              <ChevronDown
                class="h-3 w-3 opacity-65 transition-transform"
                :class="{ 'rotate-180': layoutMenuOpen }"
              />
            </button>

            <Teleport to="body">
              <div v-if="layoutMenuOpen" class="fixed inset-0 z-[58]" @click="layoutMenuOpen = false" />

              <div
                v-if="layoutMenuOpen"
                ref="layoutPanelRef"
                class="fixed z-[60] w-80 max-w-[calc(100vw-24px)] overflow-y-auto space-y-3 rounded-2xl border border-base-content/15 bg-base-100/98 p-3.5 text-xs text-base-content shadow-2xl backdrop-blur-2xl"
                :style="toolbarMenuPos"
                @click.stop
              >
                <!-- Compact Narrow/Mobile Mode Tab Bar: Switch between Filter/Sort & View/Layout -->
                <div
                  v-if="isCompactToolbar"
                  class="grid grid-cols-2 gap-1 rounded-xl bg-base-200/80 p-1"
                >
                  <button
                    type="button"
                    class="btn btn-xs border-0 rounded-lg gap-1"
                    :class="compactMenuTab === 'filter' ? 'btn-primary shadow-xs' : 'btn-ghost opacity-75'"
                    @click="compactMenuTab = 'filter'"
                  >
                    <Tag class="h-3 w-3" />
                    <span>{{ isZh ? '排序与筛选' : 'Sort & Filter' }}</span>
                    <span v-if="activeTagFilter" class="h-1.5 w-1.5 rounded-full bg-current" />
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs border-0 rounded-lg gap-1"
                    :class="compactMenuTab === 'layout' ? 'btn-primary shadow-xs' : 'btn-ghost opacity-75'"
                    @click="compactMenuTab = 'layout'"
                  >
                    <LayoutGrid class="h-3 w-3" />
                    <span>{{ isZh ? '视图排版' : 'Layout' }}</span>
                  </button>
                </div>

                <!-- Compact Tab A: Sort, Tag Filter & Collapse/Expand All -->
                <template v-if="isCompactToolbar && compactMenuTab === 'filter'">
                  <div class="space-y-1.5">
                    <div class="text-xs font-semibold opacity-70">{{ t.sort.label }}</div>
                    <div class="grid grid-cols-2 gap-1.5">
                      <button
                        v-for="opt in sortOptions"
                        :key="`cmp-sort-${opt.id}`"
                        type="button"
                        class="btn btn-xs justify-start gap-1.5 border"
                        :class="
                          settings.sortMode === opt.id
                            ? 'btn-primary border-primary shadow-xs'
                            : 'btn-ghost border-base-content/10 bg-base-200/50'
                        "
                        @click="setSortMode(opt.id)"
                      >
                        <component :is="opt.icon" class="h-3.5 w-3.5 shrink-0" />
                        <span class="truncate">{{ t.sort[opt.id] }}</span>
                      </button>
                    </div>
                  </div>

                  <div v-if="allTags.length > 0" class="space-y-2 border-t border-base-content/10 pt-2.5">
                    <div class="flex items-center justify-between">
                      <span class="font-semibold opacity-70">{{ isZh ? '标签筛选' : 'Filter by Tag' }}</span>
                      <button
                        v-if="activeTagFilter"
                        type="button"
                        class="btn btn-ghost btn-xs h-5 min-h-0 px-1.5 text-primary"
                        @click="activeTagFilter = ''"
                      >
                        {{ isZh ? '清除' : 'Clear' }}
                      </button>
                    </div>
                    <label
                      v-if="allTags.length > 6"
                      class="input input-bordered input-xs flex w-full items-center gap-1.5 px-2.5"
                    >
                      <Search class="h-3.5 w-3.5 shrink-0 opacity-60" />
                      <input
                        v-model="tagSearchQuery"
                        type="text"
                        class="min-w-0 grow bg-transparent text-xs outline-none"
                        :placeholder="isZh ? '筛选标签…' : 'Filter tags…'"
                      />
                      <button
                        v-if="tagSearchQuery"
                        type="button"
                        class="btn btn-ghost btn-xs btn-circle h-4 w-4 min-h-0 opacity-60 hover:opacity-100"
                        @click="tagSearchQuery = ''"
                      >
                        <X class="h-3 w-3" />
                      </button>
                    </label>
                    <div class="max-h-44 overflow-y-auto flex flex-wrap gap-1.5 pr-0.5">
                      <button
                        type="button"
                        class="btn btn-xs rounded-full"
                        :class="!activeTagFilter ? 'btn-primary' : 'btn-ghost bg-base-200/75'"
                        @click="activeTagFilter = ''"
                      >
                        {{ isZh ? '全部' : 'All' }}
                      </button>
                      <button
                        v-for="entry in filteredTags"
                        :key="`cmp-tag-${entry.tag}`"
                        type="button"
                        class="btn btn-xs rounded-full gap-1"
                        :class="activeTagFilter === entry.tag ? 'btn-primary' : 'btn-ghost bg-base-200/75'"
                        @click="activeTagFilter = activeTagFilter === entry.tag ? '' : entry.tag"
                      >
                        <span>#{{ entry.tag }}</span>
                        <span class="opacity-65 text-xs">{{ entry.count }}</span>
                      </button>
                    </div>
                  </div>

                  <div
                    v-if="settings.categoryViewMode === 'list' || settings.categoryViewMode === 'tile'"
                    class="grid grid-cols-2 gap-1.5 border-t border-base-content/10 pt-2.5"
                  >
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs gap-1 border border-base-content/10 bg-base-200/50"
                      @click="setAllCategoriesCollapsed(false); layoutMenuOpen = false"
                    >
                      <ChevronsUpDown class="h-3.5 w-3.5" />
                      <span>{{ isZh ? '展开全部' : 'Expand All' }}</span>
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs gap-1 border border-base-content/10 bg-base-200/50"
                      @click="setAllCategoriesCollapsed(true); layoutMenuOpen = false"
                    >
                      <ChevronsDownUp class="h-3.5 w-3.5" />
                      <span>{{ isZh ? '收起全部' : 'Collapse All' }}</span>
                    </button>
                  </div>
                </template>

                <!-- View & Layout Controls (Always visible on wide desktop, or on 'layout' tab in compact mode) -->
                <template v-else>
              <!-- 1. Category View Switcher -->
              <div>
                <div class="mb-1.5 flex items-center justify-between text-xs font-semibold opacity-70">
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
                    class="btn btn-xs h-auto flex-col gap-1 py-1.5 border"
                    :class="
                      settings.categoryViewMode === cv.id
                        ? 'btn-primary border-primary shadow-xs'
                        : !isViewComboAllowed(cv.id, settings.viewMode)
                          ? 'btn-ghost border-base-content/10 opacity-40 cursor-not-allowed'
                          : 'btn-ghost border-base-content/10 hover:border-primary/40'
                    "
                    @click="setCategoryViewMode(cv.id)"
                  >
                    <component :is="!isViewComboAllowed(cv.id, settings.viewMode) ? Lock : cv.icon" class="h-3.5 w-3.5" />
                    <span class="text-xs leading-snug">{{ t.views.categoryModes[cv.id] }}</span>
                  </button>
                </div>
              </div>

              <!-- 2. Site View Switcher -->
              <div class="border-t border-base-content/10 pt-2">
                <div class="mb-1.5 flex items-center justify-between text-xs font-semibold opacity-70">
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
                    class="btn btn-xs h-auto flex-col gap-1 py-1.5 border"
                    :class="
                      settings.viewMode === sv.id
                        ? 'btn-primary border-primary shadow-xs'
                        : !isViewComboAllowed(settings.categoryViewMode, sv.id)
                          ? 'btn-ghost border-base-content/10 opacity-40 cursor-not-allowed'
                          : 'btn-ghost border-base-content/10 hover:border-primary/40'
                    "
                    @click="setViewMode(sv.id)"
                  >
                    <component :is="!isViewComboAllowed(settings.categoryViewMode, sv.id) ? Lock : sv.icon" class="h-3.5 w-3.5" />
                    <span class="text-xs leading-snug">{{ t.views[sv.id] }}</span>
                  </button>
                </div>

                <button
                  type="button"
                  class="btn btn-xs mt-2 w-full gap-1"
                  :class="isCurrentViewDefault ? 'btn-primary btn-soft' : 'btn-ghost border border-base-content/15'"
                  @click="saveCurrentViewAsDefault"
                >
                  <Pin class="h-3 w-3" />
                  <span>
                    {{
                      isCurrentViewDefault
                        ? isZh ? '当前已是默认视图' : 'Current Default View'
                        : isZh ? '将当前视图设为默认' : 'Set as Default View'
                    }}
                  </span>
                </button>
              </div>

              <!-- 3. Nav Grid Columns (Desktop 2-5 & Mobile 1-2) -->
              <div class="border-t border-base-content/10 pt-2.5 space-y-2">
                <div class="space-y-1">
                  <div class="flex items-center justify-between">
                    <span class="font-medium opacity-80">{{ isZh ? '每行卡片数（桌面 2–5）' : 'Cards / Row (PC 2–5)' }}</span>
                    <span class="font-mono text-primary font-semibold">{{ settings.navGridColsDesktop }}</span>
                  </div>
                  <div class="grid grid-cols-4 gap-1">
                    <button
                      v-for="n in [2, 3, 4, 5]"
                      :key="n"
                      type="button"
                      class="btn btn-xs"
                      :class="settings.navGridColsDesktop === n ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                      @click="settings.navGridColsDesktop = n"
                    >
                      {{ n }}
                    </button>
                  </div>
                </div>

                <div class="flex items-center justify-between gap-2">
                  <span class="opacity-75">{{ isZh ? '手机端每行卡片' : 'Mobile Cards / Row' }}</span>
                  <div class="grid grid-cols-2 gap-1 w-24">
                    <button
                      v-for="n in [1, 2]"
                      :key="n"
                      type="button"
                      class="btn btn-xs"
                      :class="settings.navGridColsMobile === n ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                      @click="settings.navGridColsMobile = n"
                    >
                      {{ n }}
                    </button>
                  </div>
                </div>

                <!-- Show/Hide Category Item Count Badge -->
                <label class="flex cursor-pointer items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                  <span class="opacity-80">{{ isZh ? '显示分类站点数量' : 'Show Category Count' }}</span>
                  <input
                    v-model="settings.showCategoryCounts"
                    type="checkbox"
                    class="toggle toggle-primary toggle-xs"
                  />
                </label>

                <!-- 4. Inner Site Icon Columns (Auto width-adaptive or Manual 2-12) -->
                <div
                  v-if="settings.viewMode === 'icon'"
                  class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2"
                >
                  <div class="flex items-center gap-1">
                    <span class="opacity-80">{{ isZh ? '类内图标每行' : 'Icons / Row' }}</span>
                    <button
                      v-if="manualNavIconCols > 0"
                      type="button"
                      class="badge badge-primary badge-soft badge-xs cursor-pointer"
                      :title="isZh ? '恢复按宽度自动适配' : 'Reset to auto width-fit'"
                      @click="resetAutoNavIconCols"
                    >
                      {{ isZh ? '自动' : 'Auto' }}
                    </button>
                    <span v-else class="badge badge-ghost badge-xs">
                      {{ isZh ? '按宽自动' : 'Auto' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                      @click="adjustNavIconCols(-1)"
                    >
                      -
                    </button>
                    <span class="w-6 text-center font-semibold">
                      {{ manualNavIconCols > 0 ? manualNavIconCols : '-' }}
                    </span>
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                      @click="adjustNavIconCols(1)"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <!-- 5. Multi-Row Category Tile Height Mode -->
              <template v-if="settings.categoryViewMode === 'tile'">
                <div class="border-t border-base-content/10 pt-2.5 space-y-2">
                  <label class="flex cursor-pointer items-center justify-between gap-2">
                    <div>
                      <div class="font-medium">{{ isZh ? '每行磁贴等高' : 'Uniform Row Height' }}</div>
                      <div class="text-xs opacity-65">
                        {{
                          settings.categoryTileUniformHeight
                            ? isZh ? '固定高度，超出卡片内翻页' : 'Fixed height + in-card pager'
                            : isZh ? '灵活瀑布流，按条目自适应' : 'Flexible masonry by content'
                        }}
                      </div>
                    </div>
                    <input
                      v-model="settings.categoryTileUniformHeight"
                      type="checkbox"
                      class="toggle toggle-primary toggle-xs"
                    />
                  </label>

                  <div v-if="settings.categoryTileUniformHeight" class="space-y-1.5 pt-1">
                    <div class="flex items-center justify-between">
                      <span class="opacity-75">{{ isZh ? '固定高度' : 'Fixed Height' }}</span>
                      <span class="font-mono font-semibold text-primary">{{ categoryTileFixedHeightPx }}px</span>
                    </div>
                    <input
                      v-model.number="settings.categoryTileFixedHeight"
                      type="range"
                      min="160"
                      max="560"
                      step="10"
                      class="range range-primary range-xs w-full"
                    />
                    <div class="grid grid-cols-4 gap-1">
                      <button
                        v-for="h in [220, 280, 360, 440]"
                        :key="h"
                        type="button"
                        class="btn btn-xs h-6 min-h-0 text-xs"
                        :class="categoryTileFixedHeightPx === h ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                        @click="settings.categoryTileFixedHeight = h"
                      >
                        {{ h }}
                      </button>
                    </div>
                  </div>
                </div>
              </template>
                </template>
              </div>
            </Teleport>
          </div>

          <button
            type="button"
            class="btn btn-xs h-7 gap-1 rounded-xl shrink-0 whitespace-nowrap"
            :class="selectionMode ? 'btn-primary' : 'btn-ghost bg-base-200/75'"
            :title="selectionMode ? t.batchSelect.done : t.batchSelect.toggle"
            @click="toggleSelectionMode"
          >
            <CheckSquare class="h-3.5 w-3.5 shrink-0" />
            <span v-if="!isCompactToolbar || !isVeryNarrowToolbar">
              {{ selectionMode ? t.batchSelect.done : t.batchSelect.toggle }}
            </span>
          </button>

          <template v-if="!isCompactToolbar && (settings.categoryViewMode === 'list' || settings.categoryViewMode === 'tile')">
            <div class="tooltip tooltip-bottom shrink-0" :data-tip="isZh ? '展开全部' : 'Expand All'">
              <button
                type="button"
                class="btn btn-ghost btn-xs h-7 rounded-xl bg-base-200/75 gap-1"
                @click="setAllCategoriesCollapsed(false)"
              >
                <ChevronsUpDown class="h-3.5 w-3.5" />
              </button>
            </div>
            <div class="tooltip tooltip-bottom shrink-0" :data-tip="isZh ? '收起全部' : 'Collapse All'">
              <button
                type="button"
                class="btn btn-ghost btn-xs h-7 rounded-xl bg-base-200/75 gap-1"
                @click="setAllCategoriesCollapsed(true)"
              >
                <ChevronsDownUp class="h-3.5 w-3.5" />
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- Batch Selection Action Bar (Sticky below TopNavbar + NavBar so it's never occluded while scrolling!) -->
    <div
      v-if="selectionMode"
      class="sticky z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/40 px-3.5 py-2 shadow-lg transition-all duration-200"
      :class="[surfaceClass, 'sticky-bar-elevated']"
      style="top: calc(var(--navbar-height, 4.5rem) + 3.25rem)"
    >
      <div class="flex items-center gap-2 text-xs font-medium">
        <CheckSquare class="h-4 w-4 text-primary" />
        <span>
          {{ t.batchSelect.selected }}:
          <strong class="text-primary">{{ selectedIds.size }}</strong>
        </span>
        <span v-if="selectedIds.size > 0" class="hidden sm:inline opacity-60">
          · {{ isZh ? '可直接拖动已选项到子分类胶囊，或点击右侧「移动到」' : 'Drag selected items to a subcategory pill or click Move' }}
        </span>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          ref="batchMoveBtnRef"
          type="button"
          class="btn btn-primary btn-soft btn-xs gap-1"
          :disabled="selectedIds.size === 0"
          @click="toggleBatchMoveMenu"
        >
          <FolderInput class="h-3.5 w-3.5" />
          <span>{{ isZh ? '移动到' : 'Move to' }} ({{ selectedIds.size }})</span>
          <ChevronDown class="h-3 w-3 opacity-70" :class="{ 'rotate-180': batchMoveOpen }" />
        </button>

        <Teleport to="body">
          <div v-if="batchMoveOpen" class="fixed inset-0 z-[58]" @click="batchMoveOpen = false" />
          <div
            v-if="batchMoveOpen"
            ref="batchMovePanelRef"
            class="fixed z-[60] w-72 max-w-[calc(100vw-24px)] overflow-y-auto rounded-2xl border border-base-content/15 bg-base-100/98 p-2 text-xs text-base-content shadow-2xl backdrop-blur-2xl space-y-0.5"
            :style="batchMovePos"
            @click.stop
          >
            <div class="px-2 py-1 font-semibold opacity-65">
              {{ isZh ? `将 ${selectedIds.size} 个站点移动到…` : `Move ${selectedIds.size} site(s) to…` }}
            </div>
            <template v-for="cat in sortedCategories" :key="`bm-cat-${cat.id}`">
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-primary/12 hover:text-primary"
                @click="applyBatchMove(cat.id, undefined)"
              >
                <AppIcon :name="cat.icon" size-class="h-3.5 w-3.5 shrink-0 text-primary" />
                <span class="truncate font-medium">{{ cat.name }}</span>
                <span v-if="(cat.subcategories?.length || 0) > 0" class="ml-auto text-xs opacity-55">
                  {{ isZh ? '未分组' : 'Main' }}
                </span>
              </button>
              <button
                v-for="sub in cat.subcategories || []"
                :key="`bm-sub-${cat.id}-${sub.id}`"
                type="button"
                class="flex w-full items-center gap-1.5 rounded-xl pl-7 pr-2.5 py-1 text-left opacity-85 transition-colors hover:bg-primary/12 hover:text-primary hover:opacity-100"
                @click="applyBatchMove(cat.id, sub.id)"
              >
                <FolderTree class="h-3 w-3 shrink-0 text-primary/75" />
                <span class="truncate">{{ sub.name }}</span>
              </button>
            </template>
          </div>
        </Teleport>

        <button
          type="button"
          class="btn btn-ghost btn-xs"
          :disabled="selectedIds.size === 0"
          @click="clearSelection"
        >
          {{ t.batchSelect.clear }}
        </button>
        <button
          type="button"
          class="btn btn-error btn-xs gap-1"
          :disabled="selectedIds.size === 0"
          @click="confirmBatchDelete"
        >
          <Trash2 class="h-3.5 w-3.5" />
          <span>{{ t.batchSelect.deleteSelected }} ({{ selectedIds.size }})</span>
        </button>
      </div>
    </div>

    <!-- ============================================================ -->
    <!-- CATEGORY VIEW 1: ICON VIEW (Folder-style Category Icon Grid) -->
    <!-- Pairs with Site View: 'icon' | 'list'                        -->
    <!-- ============================================================ -->
    <div v-if="settings.categoryViewMode === 'icon'" class="space-y-4">
      <div class="category-icon-grid">
        <div
          v-for="cat in sortedCategories"
          :key="cat.id"
          :data-ctx-cat-id="cat.id"
          :data-diy-id="`cat:${cat.id}`"
          data-diy-group="category-cards"
          :data-diy-label="`${isZh ? '分类' : 'Category'}: ${cat.name}`"
          :data-diy-group-label="isZh ? '全部分类卡片' : 'All Category Cards'"
          :draggable="settings.sortMode === 'manual' && !selectionMode"
          class="group relative flex flex-col items-center gap-2 rounded-2xl border p-3 text-center transition-all hover:-translate-y-0.5 hover:shadow-md"
          :class="[
            surfaceClass,
            settings.sortMode === 'manual' && !selectionMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
            draggedCatId === cat.id ? 'opacity-50 scale-[0.98]' : '',
            dragOverCatId === cat.id
              ? 'border-primary ring-2 ring-primary shadow-lg'
              : activeIconCatId === cat.id
                ? 'border-primary/65 ring-2 ring-primary/35 shadow-md'
                : 'border-base-content/10 hover:border-primary/40',
            getDiyHoverClassFor(`cat:${cat.id}`, 'category-cards'),
          ]"
          :style="getDiyStyleFor(`cat:${cat.id}`, 'category-cards')"
          @click="toggleIconCategory(cat.id)"
          @dragstart="onCategoryDragStart(cat, $event)"
          @dragover="onCategoryDragOver(cat, $event)"
          @dragleave="onCategoryDragLeave(cat, $event)"
          @drop="onCategoryDrop(cat, $event)"
          @dragend="onDragEnd"
        >
          <span
            v-if="settings.showCategoryCounts !== false"
            class="badge badge-xs absolute top-2 right-2"
            :class="activeIconCatId === cat.id ? 'badge-primary' : 'badge-ghost'"
          >
            {{ itemsForCategory(cat.id).length }}
          </span>

          <!-- Folder preview tile: category icon + mini 2x2 site favicon mosaic -->
          <div
            class="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-base-content/10 bg-base-200/70 p-1.5 shadow-xs transition-transform group-hover:scale-105"
          >
            <div
              v-if="itemsForCategory(cat.id).length > 0"
              class="grid grid-cols-2 gap-1"
            >
              <SiteIcon
                v-for="preview in itemsForCategory(cat.id).slice(0, 4)"
                :key="preview.id"
                :icon="preview.icon"
                :url="preview.url"
                img-class="h-4 w-4 rounded object-contain"
                tone="solid"
              />
            </div>
            <AppIcon v-else :name="cat.icon" size-class="h-6 w-6 text-primary" />
          </div>

          <div class="flex max-w-full items-center justify-center gap-1">
            <AppIcon :name="cat.icon" size-class="h-3.5 w-3.5 shrink-0 text-primary" />
            <span class="truncate text-xs font-semibold">{{ cat.name }}</span>
          </div>

          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle absolute top-1.5 left-1.5 h-5 w-5 min-h-0 opacity-0 transition-opacity group-hover:opacity-100"
            :title="t.editCategory"
            @click.stop="emit('edit-category', cat)"
          >
            <Pencil class="h-2.5 w-2.5" />
          </button>
        </div>
      </div>

      <!-- Expanded Drawer Panel for Active Category Icon -->
      <div
        v-if="activeIconCategory"
        :data-ctx-cat-id="activeIconCategory.id"
        :data-diy-id="`cat-panel:${activeIconCategory.id}`"
        data-diy-group="category-cards"
        :data-diy-label="`${isZh ? '分类面板' : 'Category Panel'}: ${activeIconCategory.name}`"
        :data-diy-group-label="isZh ? '全部分类卡片' : 'All Category Cards'"
        class="relative rounded-2xl border border-primary/25 p-4 shadow-md transition-all"
        :class="[surfaceClass, getDiyHoverClassFor(`cat-panel:${activeIconCategory.id}`, 'category-cards')]"
        :style="getDiyStyleFor(`cat-panel:${activeIconCategory.id}`, 'category-cards')"
      >
        <div class="mb-3 flex min-w-0 items-center border-b border-base-content/10 pb-2.5">
          <h3 class="flex w-full min-w-0 items-center gap-2 text-base font-bold">
            <AppIcon :name="activeIconCategory.icon" size-class="h-4 w-4 shrink-0 text-primary" />
            <span class="min-w-0 flex-1 truncate">{{ activeIconCategory.name }}</span>
            <span
              v-if="settings.showCategoryCounts !== false"
              class="badge badge-primary badge-soft badge-sm ml-auto shrink-0"
            >
              {{ itemsForCategory(activeIconCategory.id).length }}
            </span>
          </h3>
        </div>

        <!-- Zero-footprint Floating Action Pill (reveals on top-right button zone hover) -->
        <CardActionPill
          class="absolute top-3 right-3 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            selectionMode
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
          <button
            v-if="selectionMode"
            type="button"
            class="btn btn-xs h-6 min-h-0 rounded-full"
            :class="isCategoryAllSelected(activeIconCategory.id) ? 'btn-primary' : 'btn-ghost'"
            @click="toggleSelectCategory(activeIconCategory.id)"
          >
            {{ t.batchSelect.selectCategory }}
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :title="t.addSite"
            @click="emit('add-site', activeIconCategory.id, activeSubIdForAdd(activeIconCategory.id))"
          >
            <Plus class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :class="quickAddSubCatId === activeIconCategory.id ? 'bg-primary/15 text-primary' : ''"
            :title="isZh ? '添加二级分类' : 'Add Subcategory'"
            @click="startQuickAddSub(activeIconCategory.id)"
          >
            <FolderTree class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :title="t.editCategory"
            @click="emit('edit-category', activeIconCategory)"
          >
            <Pencil class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :title="isZh ? '收起' : 'Close'"
            @click="activeIconCatId = null"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </CardActionPill>

        <!-- Secondary Subcategories Strip (Icon Drawer) -->
        <div
          v-if="(activeIconCategory.subcategories?.length || 0) > 0 || quickAddSubCatId === activeIconCategory.id"
          class="mb-3 flex flex-wrap items-center gap-1.5"
        >
          <template v-if="(activeIconCategory.subcategories?.length || 0) > 0">
            <button
              type="button"
              class="btn btn-xs h-6 min-h-0 rounded-full px-2.5 font-normal transition-all"
              :class="!(activeSubByCat[activeIconCategory.id]) ? 'btn-primary shadow-xs' : 'btn-ghost bg-base-content/7 hover:bg-base-content/14'"
              @click="selectSubcategoryTab(activeIconCategory.id, '')"
            >
              {{ isZh ? '全部' : 'All' }}
            </button>
            <button
              v-for="sub in activeIconCategory.subcategories"
              :key="sub.id"
              type="button"
              class="btn btn-xs h-6 min-h-0 gap-1 rounded-full px-2.5 font-normal transition-all"
              :class="[
                activeSubByCat[activeIconCategory.id] === sub.id
                  ? 'btn-primary shadow-xs'
                  : 'btn-ghost bg-base-content/7 hover:bg-base-content/14',
                dragOverSubKey === `${activeIconCategory.id}:${sub.id}` ? 'ring-2 ring-primary' : '',
              ]"
              @click="selectSubcategoryTab(activeIconCategory.id, sub.id)"
              @dragover="onSubPillDragOver(activeIconCategory.id, sub.id, $event)"
              @dragleave="onSubPillDragLeave(activeIconCategory.id, sub.id, $event)"
              @drop="onSubPillDrop(activeIconCategory.id, sub.id, $event)"
            >
              <span>{{ sub.name }}</span>
              <span class="opacity-65">{{ subItemCount(activeIconCategory.id, sub.id) }}</span>
            </button>
            <button
              v-if="ungroupedItemCount(activeIconCategory.id) > 0 || Boolean(draggedItemId)"
              type="button"
              class="btn btn-xs h-6 min-h-0 gap-1 rounded-full px-2.5 font-normal transition-all"
              :class="[
                activeSubByCat[activeIconCategory.id] === '__ungrouped__'
                  ? 'btn-primary shadow-xs'
                  : 'btn-ghost bg-base-content/7 hover:bg-base-content/14',
                dragOverSubKey === `${activeIconCategory.id}:__ungrouped__` ? 'ring-2 ring-primary' : '',
              ]"
              @click="selectSubcategoryTab(activeIconCategory.id, '__ungrouped__')"
              @dragover="onSubPillDragOver(activeIconCategory.id, '__ungrouped__', $event)"
              @dragleave="onSubPillDragLeave(activeIconCategory.id, '__ungrouped__', $event)"
              @drop="onSubPillDrop(activeIconCategory.id, '__ungrouped__', $event)"
            >
              <span>{{ isZh ? '未分组' : 'Other' }}</span>
              <span class="opacity-65">{{ ungroupedItemCount(activeIconCategory.id) }}</span>
            </button>
          </template>
          <div v-if="quickAddSubCatId === activeIconCategory.id" class="join">
            <input
              v-model="quickAddSubName"
              type="text"
              class="input input-bordered input-xs join-item h-6 w-28"
              :placeholder="isZh ? '子分类名…' : 'Subcategory…'"
              @keydown.enter.prevent="submitQuickAddSub(activeIconCategory.id)"
              @keydown.esc="quickAddSubCatId = null"
            />
            <button type="button" class="btn btn-primary btn-xs join-item h-6 min-h-0 px-2" @click="submitQuickAddSub(activeIconCategory.id)">
              <Check class="h-3 w-3" />
            </button>
          </div>
          <button
            v-else
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 bg-base-content/6 opacity-70 hover:opacity-100"
            :title="isZh ? '新增二级分类' : 'New subcategory'"
            @click="startQuickAddSub(activeIconCategory.id)"
          >
            <Plus class="h-3 w-3" />
          </button>
        </div>

        <div
          v-if="visibleItemsForCategory(activeIconCategory.id).length === 0"
          class="py-6 text-center text-xs opacity-55"
        >
          {{ t.sections.empty }}
        </div>

        <!-- Site Icon View inside Category Icon Panel -->
        <div
          v-else-if="settings.viewMode === 'icon'"
          :class="settings.floatingIconLabels ? 'icon-view-grid' : 'icon-view-grid-labeled'"
          :style="navIconGridStyle"
        >
          <div
            v-for="item in visibleItemsForCategory(activeIconCategory.id)"
            :key="item.id"
            :data-ctx-site-id="item.id"
            :data-diy-id="`site:${item.id}`"
            data-diy-group="site-cards"
            :data-diy-label="`${isZh ? '站点' : 'Site'}: ${item.title}`"
            :data-diy-group-label="isZh ? '全部站点卡片' : 'All Site Cards'"
            :draggable="(settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id))"
            class="group relative flex w-full flex-col items-center justify-center rounded-2xl border border-transparent p-1.5 text-center transition-all hover:z-10 hover:border-primary/30 hover:bg-base-content/10"
            :class="[
              {
                'ring-2 ring-primary/60': dragOverItemId === item.id,
                'ring-2 ring-primary bg-primary/12': selectionMode && isSelected(item.id),
                'cursor-grab': settings.sortMode === 'manual' && !selectionMode,
              },
              getDiyHoverClassFor(`site:${item.id}`, 'site-cards'),
            ]"
            :style="getDiyStyleFor(`site:${item.id}`, 'site-cards')"
            @dragstart="onDragStart(item, $event)"
            @dragover="onDragOver(item, $event)"
            @drop="onDrop(item, $event)"
            @dragend="onDragEnd"
          >
            <div
              v-if="settings.floatingIconLabels && !selectionMode"
              class="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-72 -translate-x-1/2 rounded-xl border border-base-content/15 bg-base-100/95 p-3.5 text-left shadow-2xl backdrop-blur-xl opacity-0 scale-95 transition-all duration-150 group-hover:opacity-100 group-hover:scale-100"
            >
              <div class="flex items-start gap-3">
                <div
                  class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-base-content/10 bg-base-200/70 shadow-xs"
                  :style="iconBgStyle(item.icon)"
                >
                  <SiteIcon :icon="item.icon" :url="item.url" img-class="h-6 w-6 rounded object-contain" tone="solid" />
                </div>
                <div class="min-w-0 flex-1">
                  <div class="truncate text-sm font-semibold text-base-content">{{ item.title }}</div>
                  <p v-if="item.description" class="mt-0.5 line-clamp-2 text-xs opacity-75">{{ item.description }}</p>
                  <p class="mt-0.5 truncate font-mono text-xs text-primary">
                    {{ item.url.replace(/^https?:\/\//i, '').replace(/\/$/, '') }}
                  </p>
                </div>
              </div>
            </div>

            <input
              v-if="selectionMode"
              type="checkbox"
              class="checkbox checkbox-primary checkbox-xs absolute top-1.5 left-1.5 z-10 pointer-events-none"
              :checked="isSelected(item.id)"
              tabindex="-1"
            />
            <button
              type="button"
              class="flex flex-col items-center gap-1.5 w-full"
              @click="handleItemPrimaryClick(item)"
            >
              <div
                class="site-icon-box-grid flex items-center justify-center rounded-2xl transition-transform group-hover:scale-105"
                :class="siteIconBoxClass(item.icon)"
                :style="iconBgStyle(item.icon)"
              >
                <SiteIcon
                  :icon="item.icon"
                  :url="item.url"
                  img-class="site-icon-img-grid rounded-lg object-contain"
                  :tone="settings.iconBoxStyle === 'frameless' ? 'glass' : 'solid'"
                />
              </div>
              <span v-if="!settings.floatingIconLabels" class="w-full truncate text-xs font-medium">
                {{ item.title }}
              </span>
            </button>
            <button
              type="button"
              class="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-base-content/15 bg-base-100/90 text-base-content/80 shadow-xs opacity-0 transition-opacity hover:bg-primary hover:text-primary-content group-hover:opacity-100"
              :title="t.editSite"
              @click.stop="emit('edit-site', item)"
            >
              <Pencil class="h-2.5 w-2.5" />
            </button>
          </div>
        </div>

        <!-- Site List View inside Category Icon Panel -->
        <ul v-else class="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          <li
            v-for="item in visibleItemsForCategory(activeIconCategory.id)"
            :key="item.id"
            :data-ctx-site-id="item.id"
            :data-diy-id="`site:${item.id}`"
            data-diy-group="site-cards"
            :data-diy-label="`${isZh ? '站点' : 'Site'}: ${item.title}`"
            :data-diy-group-label="isZh ? '全部站点卡片' : 'All Site Cards'"
            :draggable="(settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id))"
            class="group flex items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-200/55 px-2.5 py-2 transition-colors hover:border-primary/40 hover:bg-base-200/85"
            :class="[
              {
                'ring-2 ring-primary/50': dragOverItemId === item.id,
                'bg-primary/15 ring-1 ring-primary/50': selectionMode && isSelected(item.id),
                'cursor-grab': settings.sortMode === 'manual' && !selectionMode,
              },
              getDiyHoverClassFor(`site:${item.id}`, 'site-cards'),
            ]"
            :style="getDiyStyleFor(`site:${item.id}`, 'site-cards')"
            @dragstart="onDragStart(item, $event)"
            @dragover="onDragOver(item, $event)"
            @drop="onDrop(item, $event)"
            @dragend="onDragEnd"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-2 text-left"
              @click="handleItemPrimaryClick(item)"
            >
              <input
                v-if="selectionMode"
                type="checkbox"
                class="checkbox checkbox-primary checkbox-xs pointer-events-none"
                :checked="isSelected(item.id)"
                tabindex="-1"
              />
              <span
                v-if="item.icon && iconBgStyle(item.icon)"
                class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full p-0.5"
                :style="iconBgStyle(item.icon)"
              >
                <SiteIcon :icon="item.icon" :url="item.url" img-class="h-3.5 w-3.5 rounded object-contain" tone="solid" />
              </span>
              <SiteIcon
                v-else
                :icon="item.icon"
                :url="item.url"
                img-class="h-4 w-4 shrink-0 rounded object-contain"
                tone="solid"
              />
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-medium">{{ item.title }}</div>
                <div class="truncate text-xs opacity-60">{{ hostOf(item.url) }}</div>
              </div>
            </button>
            <div class="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square"
                @click.stop="emit('edit-site', item)"
              >
                <Pencil class="h-3 w-3" />
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square text-error"
                @click.stop="deleteItem(item.id)"
              >
                <Trash2 class="h-3 w-3" />
              </button>
            </div>
          </li>
        </ul>
      </div>
    </div>

    <!-- ============================================================ -->
    <!-- CATEGORY VIEW 2: MULTI-ROW TILE GRID / FLEXIBLE MASONRY      -->
    <!-- Supports collapse/expand, uniform fixed height + pagination, -->
    <!-- or flexible content-driven masonry heights                   -->
    <!-- ============================================================ -->
    <div
      v-else-if="settings.categoryViewMode === 'tile'"
      class="category-view-grid"
      :class="settings.categoryTileUniformHeight ? '' : 'items-start'"
    >
      <div
        v-for="(bucket, bIdx) in tileBuckets"
        :key="`tile-col-${bIdx}`"
        :class="settings.categoryTileUniformHeight ? 'contents' : 'flex min-w-0 flex-col gap-4'"
      >
        <div
          v-for="cat in bucket"
          :key="cat.id"
          :data-ctx-cat-id="cat.id"
          :data-diy-id="`cat:${cat.id}`"
          data-diy-group="category-cards"
          :data-diy-label="`${isZh ? '分类' : 'Category'}: ${cat.name}`"
          :data-diy-group-label="isZh ? '全部分类卡片' : 'All Category Cards'"
          :draggable="settings.sortMode === 'manual' && !selectionMode"
          class="card relative border border-base-content/10 shadow-sm transition-all hover:shadow-md"
          :class="[
            surfaceClass,
            settings.sortMode === 'manual' && !selectionMode ? 'cursor-grab active:cursor-grabbing' : '',
            draggedCatId === cat.id ? 'opacity-50 scale-[0.98]' : '',
            dragOverCatId === cat.id ? 'border-primary ring-2 ring-primary shadow-lg' : '',
            getDiyHoverClassFor(`cat:${cat.id}`, 'category-cards'),
          ]"
          :style="categoryTileCardStyle(cat)"
          @dragstart="onCategoryDragStart(cat, $event)"
          @dragover="onCategoryDragOver(cat, $event)"
          @dragleave="onCategoryDragLeave(cat, $event)"
          @drop="onCategoryDrop(cat, $event)"
          @dragend="onDragEnd"
        >
        <div
          class="card-body p-4"
          :class="{ 'h-full flex flex-col': settings.categoryTileUniformHeight && !cat.collapsed }"
        >
          <div class="flex min-w-0 items-center" :class="{ 'mb-1.5': !cat.collapsed }">
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 py-0.5 text-left hover:bg-base-content/10"
              @click="toggleCategoryCollapse(cat.id)"
            >
              <ChevronDown
                class="h-3.5 w-3.5 shrink-0 opacity-65 transition-transform duration-200"
                :class="{ '-rotate-90': cat.collapsed }"
              />
              <AppIcon :name="cat.icon" size-class="h-4 w-4 shrink-0 text-primary" />
              <span class="min-w-0 flex-1 truncate text-base font-bold">{{ cat.name }}</span>
              <span
                v-if="settings.showCategoryCounts !== false"
                class="badge badge-ghost badge-xs ml-auto shrink-0"
              >
                {{ itemsForCategory(cat.id).length }}
              </span>
            </button>
          </div>

          <!-- Zero-footprint Floating Action Pill (reveals only when hovering top-right button zone) -->
          <CardActionPill
            class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 shadow-md backdrop-blur-xl transition-opacity duration-150"
            :class="
              selectionMode || mobileCatMenuId === cat.id
                ? 'opacity-100'
                : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
            "
          >
            <button
              v-if="selectionMode"
              type="button"
              class="btn btn-xs h-6 min-h-0 rounded-full"
              :class="isCategoryAllSelected(cat.id) ? 'btn-primary' : 'btn-ghost'"
              @click="toggleSelectCategory(cat.id)"
            >
              {{ t.batchSelect.selectCategory }}
            </button>

            <div class="hidden sm:flex items-center gap-0.5">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :title="t.addSite"
                @click="emit('add-site', cat.id, activeSubIdForAdd(cat.id))"
              >
                <Plus class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :class="quickAddSubCatId === cat.id ? 'bg-primary/15 text-primary' : ''"
                :title="isZh ? '添加二级分类' : 'Add Subcategory'"
                @click="startQuickAddSub(cat.id)"
              >
                <FolderTree class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :title="t.editCategory"
                @click="emit('edit-category', cat)"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
            </div>

            <!-- Mobile: compact overflow menu button -->
            <div class="relative sm:hidden">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 opacity-75 hover:opacity-100"
                @click.stop="mobileCatMenuId = mobileCatMenuId === cat.id ? null : cat.id"
              >
                <MoreHorizontal class="h-3.5 w-3.5" />
              </button>
              <div
                v-if="mobileCatMenuId === cat.id"
                class="fixed inset-0 z-30"
                @click="mobileCatMenuId = null"
              />
              <ul
                v-if="mobileCatMenuId === cat.id"
                class="menu absolute right-0 top-full z-40 mt-1 w-36 rounded-xl border border-base-content/15 bg-base-100 p-1.5 shadow-xl text-xs"
              >
                <li>
                  <button
                    type="button"
                    @click="mobileCatMenuId = null; emit('add-site', cat.id, activeSubIdForAdd(cat.id))"
                  >
                    <Plus class="h-3.5 w-3.5" />
                    {{ t.addSite }}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    @click="mobileCatMenuId = null; startQuickAddSub(cat.id)"
                  >
                    <FolderTree class="h-3.5 w-3.5" />
                    {{ isZh ? '新建二级分类' : 'Add Subcategory' }}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    @click="mobileCatMenuId = null; emit('edit-category', cat)"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                    {{ t.editCategory }}
                  </button>
                </li>
              </ul>
            </div>
          </CardActionPill>

          <div v-if="!cat.collapsed" class="flex min-h-0 flex-1 flex-col">
            <div class="divider my-0.5" />

            <!-- Secondary Subcategories Pill Strip (Category Tile Card) -->
            <div
              v-if="(cat.subcategories?.length || 0) > 0 || quickAddSubCatId === cat.id"
              class="mb-1.5 flex flex-wrap items-center gap-1 pt-0.5"
            >
              <template v-if="(cat.subcategories?.length || 0) > 0">
                <button
                  type="button"
                  class="btn btn-xs h-6 min-h-0 rounded-full px-2 font-normal transition-all"
                  :class="!(activeSubByCat[cat.id]) ? 'btn-primary shadow-xs' : 'btn-ghost bg-base-content/7 hover:bg-base-content/14'"
                  @click="selectSubcategoryTab(cat.id, '')"
                >
                  {{ isZh ? '全部' : 'All' }}
                </button>
                <button
                  v-for="sub in cat.subcategories"
                  :key="sub.id"
                  type="button"
                  class="btn btn-xs h-6 min-h-0 gap-1 rounded-full px-2 font-normal transition-all"
                  :class="[
                    activeSubByCat[cat.id] === sub.id
                      ? 'btn-primary shadow-xs'
                      : 'btn-ghost bg-base-content/7 hover:bg-base-content/14',
                    dragOverSubKey === `${cat.id}:${sub.id}` ? 'ring-2 ring-primary' : '',
                  ]"
                  @click="selectSubcategoryTab(cat.id, sub.id)"
                  @dragover="onSubPillDragOver(cat.id, sub.id, $event)"
                  @dragleave="onSubPillDragLeave(cat.id, sub.id, $event)"
                  @drop="onSubPillDrop(cat.id, sub.id, $event)"
                >
                  <span class="max-w-24 truncate">{{ sub.name }}</span>
                  <span class="opacity-65">{{ subItemCount(cat.id, sub.id) }}</span>
                </button>
                <button
                  v-if="ungroupedItemCount(cat.id) > 0 || Boolean(draggedItemId)"
                  type="button"
                  class="btn btn-xs h-6 min-h-0 gap-1 rounded-full px-2 font-normal transition-all"
                  :class="[
                    activeSubByCat[cat.id] === '__ungrouped__'
                      ? 'btn-primary shadow-xs'
                      : 'btn-ghost bg-base-content/7 hover:bg-base-content/14',
                    dragOverSubKey === `${cat.id}:__ungrouped__` ? 'ring-2 ring-primary' : '',
                  ]"
                  @click="selectSubcategoryTab(cat.id, '__ungrouped__')"
                  @dragover="onSubPillDragOver(cat.id, '__ungrouped__', $event)"
                  @dragleave="onSubPillDragLeave(cat.id, '__ungrouped__', $event)"
                  @drop="onSubPillDrop(cat.id, '__ungrouped__', $event)"
                >
                  <span>{{ isZh ? '未分组' : 'Other' }}</span>
                  <span class="opacity-65">{{ ungroupedItemCount(cat.id) }}</span>
                </button>
              </template>
              <div v-if="quickAddSubCatId === cat.id" class="join">
                <input
                  v-model="quickAddSubName"
                  type="text"
                  class="input input-bordered input-xs join-item h-6 w-24"
                  :placeholder="isZh ? '子分类名…' : 'Sub…'"
                  @keydown.enter.prevent="submitQuickAddSub(cat.id)"
                  @keydown.esc="quickAddSubCatId = null"
                />
                <button type="button" class="btn btn-primary btn-xs join-item h-6 min-h-0 px-1.5" @click="submitQuickAddSub(cat.id)">
                  <Check class="h-3 w-3" />
                </button>
              </div>
              <button
                v-else
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 bg-base-content/6 opacity-70 hover:opacity-100"
                :title="isZh ? '新增二级分类' : 'New subcategory'"
                @click="startQuickAddSub(cat.id)"
              >
                <Plus class="h-3 w-3" />
              </button>
            </div>

            <div
              class="min-h-0 flex-1"
              :class="{ 'overflow-hidden': settings.categoryTileUniformHeight }"
            >
              <div
                v-if="visibleItemsForCategory(cat.id).length === 0"
                class="py-4 text-center text-xs opacity-55"
              >
                {{ t.sections.empty }}
              </div>

              <!-- Inner Site ICON VIEW inside Category Tile Card (width-adaptive or manual cols) -->
              <div
                v-else-if="settings.viewMode === 'icon'"
                :class="settings.floatingIconLabels ? 'icon-view-grid-compact pt-1' : 'icon-view-grid-compact-labeled pt-1'"
                :style="navIconGridStyle"
              >
                <div
                  v-for="item in pagedCategoryTileItems(cat.id)"
                  :key="item.id"
                  :data-ctx-site-id="item.id"
                  :data-diy-id="`site:${item.id}`"
                  data-diy-group="site-cards"
                  :data-diy-label="`${isZh ? '站点' : 'Site'}: ${item.title}`"
                  :data-diy-group-label="isZh ? '全部站点卡片' : 'All Site Cards'"
                  :draggable="(settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id))"
                  class="group relative flex flex-col items-center justify-center rounded-xl border border-transparent p-1.5 text-center transition-all hover:z-10 hover:border-primary/35 hover:bg-base-content/10"
                  :class="[
                    {
                      'ring-2 ring-primary/60': dragOverItemId === item.id,
                      'ring-1 ring-inset ring-primary bg-primary/12': selectionMode && isSelected(item.id),
                      'cursor-grab': (settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id)),
                      'tooltip tooltip-top': settings.floatingIconLabels && !selectionMode,
                    },
                    getDiyHoverClassFor(`site:${item.id}`, 'site-cards'),
                  ]"
                  :style="getDiyStyleFor(`site:${item.id}`, 'site-cards')"
                  :data-tip="settings.floatingIconLabels && !selectionMode ? item.title : undefined"
                  @dragstart="onDragStart(item, $event)"
                  @dragover="onDragOver(item, $event)"
                  @drop="onDrop(item, $event)"
                  @dragend="onDragEnd"
                >
                  <input
                    v-if="selectionMode"
                    type="checkbox"
                    class="checkbox checkbox-primary checkbox-xs absolute top-0.5 left-0.5 z-10 scale-85 pointer-events-none"
                    :checked="isSelected(item.id)"
                    tabindex="-1"
                  />
                  <button
                    type="button"
                    class="flex flex-col items-center gap-1 w-full"
                    @click="handleItemPrimaryClick(item)"
                  >
                    <div
                      class="flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-105"
                      :class="siteIconBoxClass(item.icon)"
                      :style="iconBgStyle(item.icon)"
                    >
                      <SiteIcon
                        :icon="item.icon"
                        :url="item.url"
                        img-class="h-6 w-6 rounded object-contain"
                        :tone="settings.iconBoxStyle === 'frameless' ? 'glass' : 'solid'"
                      />
                    </div>
                    <span v-if="!settings.floatingIconLabels" class="w-full truncate text-xs font-medium">
                      {{ item.title }}
                    </span>
                  </button>
                  <button
                    type="button"
                    class="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-base-content/15 bg-base-100/90 text-base-content/80 shadow-xs opacity-0 transition-opacity hover:bg-primary hover:text-primary-content group-hover:opacity-100"
                    :title="t.editSite"
                    @click.stop="emit('edit-site', item)"
                  >
                    <Pencil class="h-2.5 w-2.5" />
                  </button>
                </div>
              </div>

              <!-- Inner Site LIST VIEW inside Category Tile Card -->
              <ul v-else class="space-y-1">
                <li
                  v-for="item in pagedCategoryTileItems(cat.id)"
                  :key="item.id"
                  :data-ctx-site-id="item.id"
                  :data-diy-id="`site:${item.id}`"
                  data-diy-group="site-cards"
                  :data-diy-label="`${isZh ? '站点' : 'Site'}: ${item.title}`"
                  :data-diy-group-label="isZh ? '全部站点卡片' : 'All Site Cards'"
                  :draggable="(settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id))"
                  class="group flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-base-content/10"
                  :class="[
                    {
                      'ring-2 ring-primary/50': dragOverItemId === item.id,
                      'bg-primary/15 ring-1 ring-primary/50': selectionMode && isSelected(item.id),
                      'cursor-grab': settings.sortMode === 'manual' && !selectionMode,
                    },
                    getDiyHoverClassFor(`site:${item.id}`, 'site-cards'),
                  ]"
                  :style="getDiyStyleFor(`site:${item.id}`, 'site-cards')"
                  @dragstart="onDragStart(item, $event)"
                  @dragover="onDragOver(item, $event)"
                  @drop="onDrop(item, $event)"
                  @dragend="onDragEnd"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-2 text-left"
                    @click="handleItemPrimaryClick(item)"
                  >
                    <input
                      v-if="selectionMode"
                      type="checkbox"
                      class="checkbox checkbox-primary checkbox-xs pointer-events-none"
                      :checked="isSelected(item.id)"
                      tabindex="-1"
                    />
                    <span
                      v-if="item.icon && iconBgStyle(item.icon)"
                      class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full p-0.5"
                      :style="iconBgStyle(item.icon)"
                    >
                      <SiteIcon :icon="item.icon" :url="item.url" img-class="h-3.5 w-3.5 rounded object-contain" tone="glass" />
                    </span>
                    <SiteIcon
                      v-else
                      :icon="item.icon"
                      :url="item.url"
                      img-class="h-4 w-4 shrink-0 rounded object-contain"
                      tone="glass"
                    />
                    <span class="truncate text-sm font-medium">{{ item.title }}</span>
                  </button>
                  <div
                    class="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-square"
                      @click.stop="emit('edit-site', item)"
                    >
                      <Pencil class="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs btn-square text-error"
                      @click.stop="deleteItem(item.id)"
                    >
                      <Trash2 class="h-3 w-3" />
                    </button>
                  </div>
                </li>
              </ul>
            </div>

            <!-- In-Card Pagination Footer (active when uniform fixed height overflows) -->
            <div
              v-if="settings.categoryTileUniformHeight && categoryTileTotalPages(cat.id) > 1"
              class="mt-2 flex shrink-0 items-center justify-center gap-1 border-t border-base-content/10 pt-1.5 text-xs font-medium tabular-nums"
            >
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="categoryTileCurrentPage(cat.id) <= 1"
                @click="setCategoryTilePage(cat.id, categoryTileCurrentPage(cat.id) - 1)"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
              <span class="inline-flex items-center px-0.5 opacity-90">
                <input
                  type="text"
                  inputmode="numeric"
                  :value="categoryTileCurrentPage(cat.id)"
                  class="w-6 rounded-md bg-transparent px-0.5 text-center text-xs font-medium tabular-nums transition-colors hover:bg-base-content/10 focus:bg-base-100/80 focus:outline-none focus:ring-1 focus:ring-primary/50"
                  :aria-label="isZh ? '跳转页码' : 'Jump to page'"
                  @focus="($event.target as HTMLInputElement).select()"
                  @keydown.enter="commitCategoryTilePageInput(cat.id, $event); ($event.target as HTMLInputElement).blur()"
                  @blur="commitCategoryTilePageInput(cat.id, $event)"
                />
                <span class="opacity-65">/{{ categoryTileTotalPages(cat.id) }}</span>
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="categoryTileCurrentPage(cat.id) >= categoryTileTotalPages(cat.id)"
                @click="setCategoryTilePage(cat.id, categoryTileCurrentPage(cat.id) + 1)"
              >
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>

    <!-- ============================================================ -->
    <!-- CATEGORY VIEW 3: SINGLE-ROW LIST (Full-width Collapsible)    -->
    <!-- Pairs with Site View: 'tile' | 'icon' | 'list'               -->
    <!-- ============================================================ -->
    <div v-else class="space-y-5">
      <div
        v-for="cat in sortedCategories"
        :key="cat.id"
        :data-ctx-cat-id="cat.id"
        :data-diy-id="`cat:${cat.id}`"
        data-diy-group="category-cards"
        :data-diy-label="`${isZh ? '分类' : 'Category'}: ${cat.name}`"
        :data-diy-group-label="isZh ? '全部分类卡片' : 'All Category Cards'"
        :draggable="settings.sortMode === 'manual' && !selectionMode"
        class="relative rounded-2xl border border-base-content/10 p-3 sm:p-4 shadow-sm transition-all"
        :class="[
          surfaceClass,
          settings.sortMode === 'manual' && !selectionMode ? 'cursor-grab active:cursor-grabbing' : '',
          draggedCatId === cat.id ? 'opacity-50 scale-[0.99]' : '',
          dragOverCatId === cat.id ? 'border-primary ring-2 ring-primary shadow-lg' : '',
          getDiyHoverClassFor(`cat:${cat.id}`, 'category-cards'),
        ]"
        :style="getDiyStyleFor(`cat:${cat.id}`, 'category-cards')"
        @dragstart="onCategoryDragStart(cat, $event)"
        @dragover="onCategoryDragOver(cat, $event)"
        @dragleave="onCategoryDragLeave(cat, $event)"
        @drop="onCategoryDrop(cat, $event)"
        @dragend="onDragEnd"
      >
        <!-- Category Header (full width for title, zero button squeeze) -->
        <div class="flex min-w-0 items-center">
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-0.5 text-left hover:bg-base-content/10"
            @click="toggleCategoryCollapse(cat.id)"
          >
            <ChevronDown
              class="h-4 w-4 shrink-0 opacity-65 transition-transform duration-200"
              :class="{ '-rotate-90': cat.collapsed }"
            />
            <AppIcon :name="cat.icon" size-class="h-4 w-4 shrink-0 text-primary" />
            <h3 class="min-w-0 flex-1 truncate text-base font-bold">{{ cat.name }}</h3>
            <span
              v-if="settings.showCategoryCounts !== false"
              class="badge badge-ghost badge-sm ml-auto shrink-0"
            >
              {{ itemsForCategory(cat.id).length }}
            </span>
          </button>
        </div>

        <!-- Zero-footprint Floating Action Pill (reveals only when hovering top-right button zone) -->
        <CardActionPill
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            selectionMode
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
          <button
            v-if="selectionMode"
            type="button"
            class="btn btn-xs h-6 min-h-0 rounded-full"
            :class="isCategoryAllSelected(cat.id) ? 'btn-primary' : 'btn-ghost'"
            @click="toggleSelectCategory(cat.id)"
          >
            {{ t.batchSelect.selectCategory }}
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs h-6 min-h-0 gap-1 rounded-full px-2"
            :title="t.addSite"
            @click="emit('add-site', cat.id, activeSubIdForAdd(cat.id))"
          >
            <Plus class="h-3.5 w-3.5" />
            <span class="hidden sm:inline text-xs">{{ t.addSite }}</span>
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :class="quickAddSubCatId === cat.id ? 'bg-primary/15 text-primary' : ''"
            :title="isZh ? '添加二级分类' : 'Add Subcategory'"
            @click="startQuickAddSub(cat.id)"
          >
            <FolderTree class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :title="t.editCategory"
            @click="emit('edit-category', cat)"
          >
            <Pencil class="h-3.5 w-3.5" />
          </button>
        </CardActionPill>

        <!-- Animated Accordion Content -->
        <div class="accordion-grid" :data-collapsed="cat.collapsed">
          <div class="accordion-inner">
            <div class="pt-3">
              <!-- Secondary Subcategories Pill Strip (Single-Row List Category) -->
              <div
                v-if="(cat.subcategories?.length || 0) > 0 || quickAddSubCatId === cat.id"
                class="mb-2.5 flex flex-wrap items-center gap-1.5"
              >
                <template v-if="(cat.subcategories?.length || 0) > 0">
                  <button
                    type="button"
                    class="btn btn-xs h-6 min-h-0 rounded-full px-2.5 font-normal transition-all"
                    :class="!(activeSubByCat[cat.id]) ? 'btn-primary shadow-xs' : 'btn-ghost bg-base-content/7 hover:bg-base-content/14'"
                    @click="selectSubcategoryTab(cat.id, '')"
                  >
                    {{ isZh ? '全部' : 'All' }}
                  </button>
                  <button
                    v-for="sub in cat.subcategories"
                    :key="sub.id"
                    type="button"
                    class="btn btn-xs h-6 min-h-0 gap-1 rounded-full px-2.5 font-normal transition-all"
                    :class="[
                      activeSubByCat[cat.id] === sub.id
                        ? 'btn-primary shadow-xs'
                        : 'btn-ghost bg-base-content/7 hover:bg-base-content/14',
                      dragOverSubKey === `${cat.id}:${sub.id}` ? 'ring-2 ring-primary' : '',
                    ]"
                    @click="selectSubcategoryTab(cat.id, sub.id)"
                    @dragover="onSubPillDragOver(cat.id, sub.id, $event)"
                    @dragleave="onSubPillDragLeave(cat.id, sub.id, $event)"
                    @drop="onSubPillDrop(cat.id, sub.id, $event)"
                  >
                    <span>{{ sub.name }}</span>
                    <span class="opacity-65">{{ subItemCount(cat.id, sub.id) }}</span>
                  </button>
                  <button
                    v-if="ungroupedItemCount(cat.id) > 0 || Boolean(draggedItemId)"
                    type="button"
                    class="btn btn-xs h-6 min-h-0 gap-1 rounded-full px-2.5 font-normal transition-all"
                    :class="[
                      activeSubByCat[cat.id] === '__ungrouped__'
                        ? 'btn-primary shadow-xs'
                        : 'btn-ghost bg-base-content/7 hover:bg-base-content/14',
                      dragOverSubKey === `${cat.id}:__ungrouped__` ? 'ring-2 ring-primary' : '',
                    ]"
                    @click="selectSubcategoryTab(cat.id, '__ungrouped__')"
                    @dragover="onSubPillDragOver(cat.id, '__ungrouped__', $event)"
                    @dragleave="onSubPillDragLeave(cat.id, '__ungrouped__', $event)"
                    @drop="onSubPillDrop(cat.id, '__ungrouped__', $event)"
                  >
                    <span>{{ isZh ? '未分组' : 'Other' }}</span>
                    <span class="opacity-65">{{ ungroupedItemCount(cat.id) }}</span>
                  </button>
                </template>
                <div v-if="quickAddSubCatId === cat.id" class="join">
                  <input
                    v-model="quickAddSubName"
                    type="text"
                    class="input input-bordered input-xs join-item h-6 w-28"
                    :placeholder="isZh ? '子分类名…' : 'Subcategory…'"
                    @keydown.enter.prevent="submitQuickAddSub(cat.id)"
                    @keydown.esc="quickAddSubCatId = null"
                  />
                  <button type="button" class="btn btn-primary btn-xs join-item h-6 min-h-0 px-2" @click="submitQuickAddSub(cat.id)">
                    <Check class="h-3 w-3" />
                  </button>
                </div>
                <button
                  v-else
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 bg-base-content/6 opacity-70 hover:opacity-100"
                  :title="isZh ? '新增二级分类' : 'New subcategory'"
                  @click="startQuickAddSub(cat.id)"
                >
                  <Plus class="h-3 w-3" />
                </button>
              </div>

              <div
                v-if="visibleItemsForCategory(cat.id).length === 0"
                class="py-6 text-center text-xs opacity-55"
              >
                {{ t.sections.empty }}
              </div>

              <!-- TILE VIEW (Adaptive Auto-Fill Grid) -->
              <div
                v-else-if="settings.viewMode === 'tile'"
                class="tile-view-grid"
              >
                <article
                  v-for="item in visibleItemsForCategory(cat.id)"
                  :key="item.id"
                  :data-ctx-site-id="item.id"
                  :data-diy-id="`site:${item.id}`"
                  data-diy-group="site-cards"
                  :data-diy-label="`${isZh ? '站点' : 'Site'}: ${item.title}`"
                  :data-diy-group-label="isZh ? '全部站点卡片' : 'All Site Cards'"
                  :draggable="(settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id))"
                  class="group relative flex flex-col justify-between rounded-xl border border-base-content/10 bg-base-200/60 p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-base-200/80 hover:shadow-md"
                  :class="[
                    {
                      'ring-2 ring-primary/60': dragOverItemId === item.id,
                      'ring-2 ring-primary bg-primary/12': selectionMode && isSelected(item.id),
                      'cursor-pointer': selectionMode,
                      'cursor-grab active:cursor-grabbing': settings.sortMode === 'manual' && !selectionMode,
                    },
                    getDiyHoverClassFor(`site:${item.id}`, 'site-cards'),
                  ]"
                  :style="getDiyStyleFor(`site:${item.id}`, 'site-cards')"
                  @click="selectionMode ? toggleSelect(item.id) : undefined"
                  @dragstart="onDragStart(item, $event)"
                  @dragover="onDragOver(item, $event)"
                  @drop="onDrop(item, $event)"
                  @dragend="onDragEnd"
                >
                  <input
                    v-if="selectionMode"
                    type="checkbox"
                    class="checkbox checkbox-primary checkbox-xs absolute top-2.5 right-2.5 pointer-events-none"
                    :checked="isSelected(item.id)"
                    tabindex="-1"
                  />
                  <!-- Floating Hover Action Pill -->
                  <div
                    v-if="!selectionMode"
                    class="absolute top-2 right-2 z-10 flex items-center gap-0.5 rounded-lg border border-base-content/10 bg-base-100/90 p-0.5 shadow-sm backdrop-blur-md opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                  >
                    <div class="tooltip tooltip-top" :data-tip="t.sections.pinned">
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0"
                        :class="{ 'text-primary': item.pinned }"
                        @click.stop="togglePin(item.id)"
                      >
                        <Pin class="h-3 w-3" />
                      </button>
                    </div>
                    <div class="tooltip tooltip-top" :data-tip="t.editSite">
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0"
                        @click.stop="emit('edit-site', item)"
                      >
                        <Pencil class="h-3 w-3" />
                      </button>
                    </div>
                    <div class="tooltip tooltip-top" :data-tip="t.form.delete">
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0 text-error"
                        @click.stop="deleteItem(item.id)"
                      >
                        <Trash2 class="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div class="flex items-center gap-3">
                    <button
                      type="button"
                      class="site-icon-box-tile flex shrink-0 items-center justify-center rounded-xl"
                      :class="siteIconBoxClass(item.icon)"
                      :style="iconBgStyle(item.icon)"
                      @click.stop="handleItemPrimaryClick(item)"
                    >
                      <SiteIcon
                        :icon="item.icon"
                        :url="item.url"
                        img-class="site-icon-img-tile rounded-lg object-contain"
                        tone="solid"
                      />
                    </button>

                    <div class="min-w-0 flex-1 pr-14 sm:pr-0">
                      <button
                        type="button"
                        class="flex w-full items-center gap-1.5 text-left"
                        @click.stop="handleItemPrimaryClick(item)"
                      >
                        <span class="truncate font-semibold text-sm group-hover:text-primary">
                          {{ item.title }}
                        </span>
                        <ExternalLink
                          v-if="!selectionMode"
                          class="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60"
                        />
                      </button>
                      <div class="mt-0.5 text-xs">
                        <p class="line-clamp-2 opacity-70 group-hover:hidden">
                          {{ item.description || hostOf(item.url) }}
                        </p>
                        <p class="hidden line-clamp-2 break-all font-mono text-xs text-primary group-hover:block">
                          {{ item.url.replace(/^https?:\/\//i, '').replace(/\/$/, '') }}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    v-if="item.tags.length > 0 || item.clicks > 0"
                    class="mt-2.5 flex min-w-0 flex-wrap items-center gap-1"
                  >
                    <button
                      v-for="tag in item.tags.slice(0, 3)"
                      :key="tag"
                      type="button"
                      class="badge badge-ghost badge-xs hover:badge-primary transition-colors cursor-pointer"
                      @click.stop="activeTagFilter = activeTagFilter === tag ? '' : tag"
                    >
                      #{{ tag }}
                    </button>
                    <span
                      v-if="item.clicks > 0"
                      class="badge badge-primary badge-soft badge-xs"
                    >
                      {{ item.clicks }}
                    </span>
                  </div>
                </article>
              </div>

              <!-- ICON VIEW -->
              <div
                v-else-if="settings.viewMode === 'icon'"
                :class="settings.floatingIconLabels ? 'icon-view-grid' : 'icon-view-grid-labeled'"
                :style="navIconGridStyle"
              >
                <div
                  v-for="item in visibleItemsForCategory(cat.id)"
                  :key="item.id"
                  :data-ctx-site-id="item.id"
                  :data-diy-id="`site:${item.id}`"
                  data-diy-group="site-cards"
                  :data-diy-label="`${isZh ? '站点' : 'Site'}: ${item.title}`"
                  :data-diy-group-label="isZh ? '全部站点卡片' : 'All Site Cards'"
                  :draggable="(settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id))"
                  class="group relative flex w-full flex-col items-center justify-center rounded-2xl border border-transparent p-1.5 text-center transition-all hover:z-10 hover:border-primary/30 hover:bg-base-content/10"
                  :class="[
                    {
                      'ring-2 ring-primary/60': dragOverItemId === item.id,
                      'ring-1 ring-inset ring-primary bg-primary/12': selectionMode && isSelected(item.id),
                      'cursor-grab': (settings.sortMode === 'manual' && !selectionMode) || (selectionMode && isSelected(item.id)),
                    },
                    getDiyHoverClassFor(`site:${item.id}`, 'site-cards'),
                  ]"
                  :style="getDiyStyleFor(`site:${item.id}`, 'site-cards')"
                  @dragstart="onDragStart(item, $event)"
                  @dragover="onDragOver(item, $event)"
                  @drop="onDrop(item, $event)"
                  @dragend="onDragEnd"
                >
                  <!-- Tile-style Floating Hover Bubble -->
                  <div
                    v-if="settings.floatingIconLabels && !selectionMode"
                    class="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-72 -translate-x-1/2 rounded-xl border border-base-content/15 bg-base-100/95 p-3.5 text-left shadow-2xl backdrop-blur-xl opacity-0 scale-95 transition-all duration-150 group-hover:opacity-100 group-hover:scale-100"
                  >
                    <div class="flex items-start gap-3">
                      <div
                        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-base-content/10 bg-base-200/70 shadow-xs"
                        :style="iconBgStyle(item.icon)"
                      >
                        <SiteIcon
                          :icon="item.icon"
                          :url="item.url"
                          img-class="h-6 w-6 rounded object-contain"
                          tone="solid"
                        />
                      </div>
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-sm font-semibold text-base-content">
                          {{ item.title }}
                        </div>
                        <p v-if="item.description" class="mt-0.5 line-clamp-2 text-xs opacity-75">
                          {{ item.description }}
                        </p>
                        <p class="mt-0.5 truncate font-mono text-xs text-primary">
                          {{ item.url.replace(/^https?:\/\//i, '').replace(/\/$/, '') }}
                        </p>
                      </div>
                    </div>
                    <div
                      v-if="item.tags.length > 0 || item.clicks > 0"
                      class="mt-2.5 flex flex-wrap items-center gap-1"
                    >
                      <span
                        v-for="tag in item.tags.slice(0, 3)"
                        :key="tag"
                        class="badge badge-ghost badge-xs"
                      >
                        #{{ tag }}
                      </span>
                      <span
                        v-if="item.clicks > 0"
                        class="badge badge-primary badge-soft badge-xs"
                      >
                        {{ item.clicks }}
                      </span>
                    </div>
                  </div>

                  <input
                    v-if="selectionMode"
                    type="checkbox"
                    class="checkbox checkbox-primary checkbox-xs absolute top-1.5 left-1.5 z-10 pointer-events-none"
                    :checked="isSelected(item.id)"
                    tabindex="-1"
                  />
                  <button
                    type="button"
                    class="flex flex-col items-center gap-1.5 w-full"
                    @click="handleItemPrimaryClick(item)"
                  >
                    <div
                      class="site-icon-box-grid flex items-center justify-center rounded-2xl transition-transform group-hover:scale-105"
                      :class="siteIconBoxClass(item.icon)"
                      :style="iconBgStyle(item.icon)"
                    >
                      <SiteIcon
                        :icon="item.icon"
                        :url="item.url"
                        img-class="site-icon-img-grid rounded-lg object-contain"
                        :tone="settings.iconBoxStyle === 'frameless' ? 'glass' : 'solid'"
                      />
                    </div>
                    <span
                      v-if="!settings.floatingIconLabels"
                      class="w-full truncate text-xs font-medium"
                    >
                      {{ item.title }}
                    </span>
                  </button>

                  <button
                    type="button"
                    class="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-base-content/15 bg-base-100/90 text-base-content/80 shadow-xs opacity-0 transition-opacity hover:bg-primary hover:text-primary-content group-hover:opacity-100"
                    :title="t.editSite"
                    @click.stop="emit('edit-site', item)"
                  >
                    <Pencil class="h-2.5 w-2.5" />
                  </button>
                </div>
              </div>

              <!-- LIST VIEW -->
              <div
                v-else
                class="overflow-x-auto rounded-xl border border-base-content/10"
              >
                <table class="table table-sm w-full">
                  <thead class="bg-base-200/60">
                    <tr>
                      <th class="text-left w-10" v-if="selectionMode">
                        <input
                          type="checkbox"
                          class="checkbox checkbox-primary checkbox-xs"
                          :checked="isCategoryAllSelected(cat.id)"
                          @change="toggleSelectCategory(cat.id)"
                        />
                      </th>
                      <th class="text-left w-10" v-if="settings.sortMode === 'manual' && !selectionMode"></th>
                      <th class="text-left">{{ t.table.site }}</th>
                      <th
                        class="text-left"
                        :class="{ 'hidden sm:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        {{ t.table.url }}
                      </th>
                      <th
                        class="text-left"
                        :class="{ 'hidden md:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        {{ t.table.description }}
                      </th>
                      <th
                        class="text-left w-20"
                        :class="{ 'hidden sm:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        {{ t.table.clicks }}
                      </th>
                      <th class="text-left w-36">{{ t.table.actions }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="item in visibleItemsForCategory(cat.id)"
                      :key="item.id"
                      :data-ctx-site-id="item.id"
                      :data-diy-id="`site:${item.id}`"
                      data-diy-group="site-cards"
                      :data-diy-label="`${isZh ? '站点' : 'Site'}: ${item.title}`"
                      :data-diy-group-label="isZh ? '全部站点卡片' : 'All Site Cards'"
                      :draggable="
                        inlineEditId !== item.id &&
                        ((settings.sortMode === 'manual' && !selectionMode) ||
                          (selectionMode && isSelected(item.id)))
                      "
                      class="hover:bg-base-content/10 transition-colors"
                      :class="[
                        {
                          'bg-primary/10': dragOverItemId === item.id || (selectionMode && isSelected(item.id)),
                          'cursor-pointer': selectionMode,
                        },
                        getDiyHoverClassFor(`site:${item.id}`, 'site-cards'),
                      ]"
                      :style="getDiyStyleFor(`site:${item.id}`, 'site-cards')"
                      @click="selectionMode ? toggleSelect(item.id) : undefined"
                      @dragstart="onDragStart(item, $event)"
                      @dragover="onDragOver(item, $event)"
                      @drop="onDrop(item, $event)"
                      @dragend="onDragEnd"
                      @dblclick="!selectionMode ? startInlineEdit(item) : undefined"
                    >
                      <td v-if="selectionMode" class="align-middle">
                        <input
                          type="checkbox"
                          class="checkbox checkbox-primary checkbox-xs pointer-events-none"
                          :checked="isSelected(item.id)"
                          tabindex="-1"
                        />
                      </td>
                      <td v-if="settings.sortMode === 'manual' && !selectionMode" class="cursor-grab opacity-55 align-middle">
                        <GripVertical class="h-4 w-4" />
                      </td>
                      <td class="align-middle">
                        <div v-if="inlineEditId === item.id" class="mui-field">
                          <input
                            v-model="inlineDraft.title"
                            type="text"
                            class="input input-bordered input-xs w-full min-w-28"
                            @keydown.enter="saveInlineEdit(item)"
                            @keydown.esc="cancelInlineEdit"
                          />
                        </div>
                        <div v-else class="flex items-center gap-2.5">
                          <span
                            v-if="item.icon && iconBgStyle(item.icon)"
                            class="inline-flex shrink-0 items-center justify-center rounded-full p-1"
                            :style="iconBgStyle(item.icon)"
                          >
                            <SiteIcon
                              :icon="item.icon"
                              :url="item.url"
                              img-class="site-icon-img-sm shrink-0 rounded object-contain"
                              tone="glass"
                            />
                          </span>
                          <SiteIcon
                            v-else
                            :icon="item.icon"
                            :url="item.url"
                            img-class="site-icon-img-sm shrink-0 rounded object-contain"
                            tone="glass"
                          />
                          <span class="font-medium whitespace-nowrap">{{ item.title }}</span>
                        </div>
                      </td>
                      <td
                        class="max-w-48 align-middle text-xs opacity-70"
                        :class="{ 'hidden sm:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        <div v-if="inlineEditId === item.id" class="mui-field">
                          <input
                            v-model="inlineDraft.url"
                            type="text"
                            class="input input-bordered input-xs w-full min-w-36"
                            @keydown.enter="saveInlineEdit(item)"
                            @keydown.esc="cancelInlineEdit"
                          />
                        </div>
                        <span v-else class="block truncate">{{ hostOf(item.url) }}</span>
                      </td>
                      <td
                        class="max-w-64 align-middle text-xs opacity-75"
                        :class="{ 'hidden md:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        <div v-if="inlineEditId === item.id" class="mui-field">
                          <input
                            v-model="inlineDraft.description"
                            type="text"
                            class="input input-bordered input-xs w-full min-w-40"
                            @keydown.enter="saveInlineEdit(item)"
                            @keydown.esc="cancelInlineEdit"
                          />
                        </div>
                        <span v-else class="block truncate">{{ item.description || '—' }}</span>
                      </td>
                      <td
                        class="align-middle"
                        :class="{ 'hidden sm:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        <span class="badge badge-ghost badge-xs">{{ item.clicks }}</span>
                      </td>
                      <td class="align-middle">
                        <div v-if="inlineEditId === item.id" class="flex items-center gap-1">
                          <button
                            type="button"
                            class="btn btn-success btn-xs gap-1"
                            :title="t.inlineEdit.saveRow"
                            @click="saveInlineEdit(item)"
                          >
                            <Check class="h-3.5 w-3.5" />
                            <span>{{ t.form.save }}</span>
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square"
                            :title="t.inlineEdit.cancelRow"
                            @click="cancelInlineEdit"
                          >
                            <X class="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div v-else class="flex items-center gap-1">
                          <button
                            type="button"
                            class="btn btn-primary btn-xs gap-1"
                            @click.stop="recordVisit(item)"
                          >
                            <ExternalLink class="h-3 w-3" />
                            <span>{{ t.table.launch }}</span>
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square"
                            :class="{ 'text-primary': item.pinned }"
                            @click.stop="togglePin(item.id)"
                          >
                            <Pin class="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square"
                            :title="t.inlineEdit.toggle"
                            @click.stop="startInlineEdit(item)"
                          >
                            <Pencil class="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square text-error"
                            @click.stop="deleteItem(item.id)"
                          >
                            <Trash2 class="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
