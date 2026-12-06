<script setup lang="ts">
import {
  ArrowDownAZ,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  ExternalLink,
  Flame,
  Globe,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-vue-next'
import { reactive, ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavCategory, NavItem, SortMode } from '../types/navigation'
import { iconImgStyle, parseIconSpec } from '../utils/iconStyle'
import AppIcon from './AppIcon.vue'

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

const emit = defineEmits<{
  (e: 'add-site', categoryId: string): void
  (e: 'edit-site', item: NavItem): void
  (e: 'edit-category', category: NavCategory): void
}>()

const {
  sortedCategories,
  settings,
  surfaceClass,
  activeTagFilter,
  allTags,
  t,
  itemsForCategory,
  recordVisit,
  togglePin,
  updateItem,
  deleteItem,
  batchDeleteItems,
  reorderItem,
  toggleCategoryCollapse,
  setAllCategoriesCollapsed,
  setSortMode,
} = useNavigationStore()

const selectionMode = ref(false)
const selectedIds = ref<Set<string>>(new Set())

function toggleSelectionMode() {
  selectionMode.value = !selectionMode.value
  if (!selectionMode.value) {
    selectedIds.value = new Set()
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
  const list = itemsForCategory(categoryId)
  return list.length > 0 && list.every((i) => selectedIds.value.has(i.id))
}

function toggleSelectCategory(categoryId: string) {
  const list = itemsForCategory(categoryId)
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

function onDragStart(item: NavItem, e: DragEvent) {
  if (settings.value.sortMode !== 'manual') {
    e.preventDefault()
    return
  }
  draggedItemId.value = item.id
  e.dataTransfer?.setData('text/plain', item.id)
}

function onDragOver(item: NavItem, e: DragEvent) {
  if (settings.value.sortMode !== 'manual') return
  e.preventDefault()
  dragOverItemId.value = item.id
}

function onDrop(target: NavItem, e: DragEvent) {
  if (settings.value.sortMode !== 'manual') return
  e.preventDefault()
  const sourceId = draggedItemId.value || e.dataTransfer?.getData('text/plain')
  if (sourceId && sourceId !== target.id) {
    reorderItem(sourceId, target.id)
  }
  draggedItemId.value = null
  dragOverItemId.value = null
}

function onDragEnd() {
  draggedItemId.value = null
  dragOverItemId.value = null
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
    <!-- Toolbar: Sort controls + Expand/Collapse all -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-xs font-medium opacity-65">{{ t.sort.label }}:</span>
        <div class="join rounded-xl bg-base-200/70 p-0.5">
          <button
            v-for="opt in sortOptions"
            :key="opt.id"
            type="button"
            class="btn btn-xs join-item border-0 gap-1"
            :class="
              settings.sortMode === opt.id
                ? 'btn-neutral shadow-xs'
                : 'btn-ghost opacity-75 hover:opacity-100'
            "
            @click="setSortMode(opt.id)"
          >
            <component :is="opt.icon" class="h-3 w-3" />
            <span>{{ t.sort[opt.id] }}</span>
          </button>
        </div>
        <span
          v-if="settings.sortMode === 'manual'"
          class="hidden md:inline-flex items-center gap-1 text-xs opacity-60 ml-1"
        >
          <GripVertical class="h-3.5 w-3.5" />
          {{ t.sort.dragHint }}
        </span>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="btn btn-xs gap-1"
          :class="selectionMode ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
          @click="toggleSelectionMode"
        >
          <CheckSquare class="h-3.5 w-3.5" />
          <span>{{ selectionMode ? t.batchSelect.done : t.batchSelect.toggle }}</span>
        </button>

        <template v-if="settings.viewMode !== 'category'">
          <div class="tooltip tooltip-bottom" :data-tip="settings.locale === 'zh' ? '展开全部' : 'Expand All'">
            <button
              type="button"
              class="btn btn-ghost btn-xs gap-1"
              @click="setAllCategoriesCollapsed(false)"
            >
              <ChevronsUpDown class="h-3.5 w-3.5" />
            </button>
          </div>
          <div class="tooltip tooltip-bottom" :data-tip="settings.locale === 'zh' ? '收起全部' : 'Collapse All'">
            <button
              type="button"
              class="btn btn-ghost btn-xs gap-1"
              @click="setAllCategoriesCollapsed(true)"
            >
              <ChevronsDownUp class="h-3.5 w-3.5" />
            </button>
          </div>
        </template>
      </div>
    </div>

    <!-- Tag Filter Bar (shown when library has tags and tags enabled) -->
    <div v-if="settings.showSiteTags && allTags.length > 0" class="flex flex-wrap items-center gap-1.5">
      <span class="inline-flex items-center gap-1 text-xs opacity-65">
        <Tag class="h-3.5 w-3.5" />
      </span>
      <button
        type="button"
        class="btn btn-xs rounded-full"
        :class="!activeTagFilter ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
        @click="activeTagFilter = ''"
      >
        {{ settings.locale === 'zh' ? '全部' : 'All' }}
      </button>
      <button
        v-for="entry in allTags"
        :key="entry.tag"
        type="button"
        class="btn btn-xs rounded-full gap-1"
        :class="activeTagFilter === entry.tag ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
        @click="activeTagFilter = activeTagFilter === entry.tag ? '' : entry.tag"
      >
        <span>#{{ entry.tag }}</span>
        <span class="opacity-65 text-[10px]">{{ entry.count }}</span>
      </button>
    </div>

    <!-- Batch Selection Action Bar -->
    <div
      v-if="selectionMode"
      class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/35 px-3.5 py-2.5 shadow-sm"
      :class="surfaceClass"
    >
      <div class="flex items-center gap-2 text-xs font-medium">
        <CheckSquare class="h-4 w-4 text-primary" />
        <span>
          {{ t.batchSelect.selected }}:
          <strong class="text-primary">{{ selectedIds.size }}</strong>
        </span>
      </div>
      <div class="flex items-center gap-2">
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
    <!-- CATEGORY GRID VIEW (Max 4 columns per row, modal editing)    -->
    <!-- ============================================================ -->
    <div
      v-if="settings.viewMode === 'category'"
      class="category-view-grid"
    >
      <div
        v-for="cat in sortedCategories"
        :key="cat.id"
        class="card group/catcard border border-base-content/10 shadow-sm transition-all hover:shadow-md"
        :class="surfaceClass"
      >
        <div class="card-body p-4">
          <div class="mb-2 flex items-center justify-between gap-2">
            <h3 class="flex min-w-0 items-center gap-2 text-base font-bold">
              <AppIcon :name="cat.icon" size-class="h-4 w-4 text-primary" />
              <span class="truncate">{{ cat.name }}</span>
              <span class="badge badge-ghost badge-xs">
                {{ itemsForCategory(cat.id).length }}
              </span>
            </h3>
            <div class="flex shrink-0 items-center gap-0.5">
              <button
                v-if="selectionMode"
                type="button"
                class="btn btn-xs"
                :class="isCategoryAllSelected(cat.id) ? 'btn-primary' : 'btn-ghost'"
                @click="toggleSelectCategory(cat.id)"
              >
                {{ t.batchSelect.selectCategory }}
              </button>

              <!-- Desktop: hover-only actions -->
              <div
                class="hidden sm:flex items-center gap-0.5 opacity-0 pointer-events-none transition-opacity duration-150 group-hover/catcard:opacity-100 group-hover/catcard:pointer-events-auto"
              >
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle"
                  :title="t.addSite"
                  @click="emit('add-site', cat.id)"
                >
                  <Plus class="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle"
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
                  class="btn btn-ghost btn-xs btn-circle opacity-65 hover:opacity-100"
                  @click.stop="mobileCatMenuId = mobileCatMenuId === cat.id ? null : cat.id"
                >
                  <MoreHorizontal class="h-4 w-4" />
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
                      @click="mobileCatMenuId = null; emit('add-site', cat.id)"
                    >
                      <Plus class="h-3.5 w-3.5" />
                      {{ t.addSite }}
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
            </div>
          </div>

          <div class="divider my-0.5" />

          <ul class="space-y-1">
            <li
              v-for="item in itemsForCategory(cat.id)"
              :key="item.id"
              :draggable="settings.sortMode === 'manual' && !selectionMode"
              class="group flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-base-200/75"
              :class="{
                'ring-2 ring-primary/50': dragOverItemId === item.id,
                'bg-primary/15 ring-1 ring-primary/50': selectionMode && isSelected(item.id),
                'cursor-grab': settings.sortMode === 'manual' && !selectionMode,
              }"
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
                  <img :src="item.icon" alt="" class="h-3.5 w-3.5 rounded object-contain" loading="lazy" />
                </span>
                <img
                  v-else-if="item.icon"
                  :src="item.icon"
                  alt=""
                  class="h-4 w-4 shrink-0 rounded object-contain"
                  loading="lazy"
                />
                <Globe v-else class="h-4 w-4 shrink-0 opacity-60" />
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

          <div
            v-if="itemsForCategory(cat.id).length === 0"
            class="py-4 text-center text-xs opacity-55"
          >
            {{ t.sections.empty }}
          </div>
        </div>
      </div>
    </div>

    <!-- ============================================================ -->
    <!-- TILE / ICON / LIST VIEWS (Grouped by Collapsible Categories) -->
    <!-- ============================================================ -->
    <div v-else class="space-y-5">
      <div
        v-for="cat in sortedCategories"
        :key="cat.id"
        class="rounded-2xl border border-base-content/10 p-3 sm:p-4 shadow-sm transition-colors"
        :class="surfaceClass"
      >
        <!-- Category Header -->
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="flex min-w-0 items-center gap-2 rounded-lg px-1 py-0.5 text-left hover:bg-base-200/60"
            @click="toggleCategoryCollapse(cat.id)"
          >
            <ChevronDown
              class="h-4 w-4 shrink-0 opacity-65 transition-transform duration-200"
              :class="{ '-rotate-90': cat.collapsed }"
            />
            <AppIcon :name="cat.icon" size-class="h-4 w-4 text-primary" />
            <h3 class="truncate text-base font-bold">{{ cat.name }}</h3>
            <span class="badge badge-ghost badge-sm">
              {{ itemsForCategory(cat.id).length }}
            </span>
          </button>

          <div class="flex shrink-0 items-center gap-1">
            <button
              v-if="selectionMode"
              type="button"
              class="btn btn-xs"
              :class="isCategoryAllSelected(cat.id) ? 'btn-primary' : 'btn-ghost'"
              @click="toggleSelectCategory(cat.id)"
            >
              {{ t.batchSelect.selectCategory }}
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-xs gap-1"
              @click="emit('add-site', cat.id)"
            >
              <Plus class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">{{ t.addSite }}</span>
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-square"
              :title="t.editCategory"
              @click="emit('edit-category', cat)"
            >
              <Pencil class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <!-- Animated Accordion Content -->
        <div class="accordion-grid" :data-collapsed="cat.collapsed">
          <div class="accordion-inner">
            <div class="pt-3">
              <div
                v-if="itemsForCategory(cat.id).length === 0"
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
                  v-for="item in itemsForCategory(cat.id)"
                  :key="item.id"
                  :draggable="settings.sortMode === 'manual' && !selectionMode"
                  class="group relative flex flex-col justify-between rounded-xl border border-base-content/10 bg-base-200/45 p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-base-200/80 hover:shadow-md"
                  :class="{
                    'ring-2 ring-primary/60': dragOverItemId === item.id,
                    'ring-2 ring-primary bg-primary/12': selectionMode && isSelected(item.id),
                    'cursor-pointer': selectionMode,
                    'cursor-grab active:cursor-grabbing': settings.sortMode === 'manual' && !selectionMode,
                  }"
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
                  <!-- Floating Hover Action Pill (top-right, zero layout footprint) -->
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
                      <img
                        v-if="item.icon"
                        :src="item.icon"
                        alt=""
                        class="site-icon-img-tile rounded-lg object-contain"
                        :style="iconImgStyle(item.icon)"
                        loading="lazy"
                      />
                      <Globe v-else class="site-icon-img-tile opacity-60" />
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
                      <div v-if="settings.showSiteDesc || settings.showSiteUrl" class="mt-0.5 text-xs">
                        <p
                          v-if="settings.showSiteDesc"
                          class="line-clamp-2 opacity-70"
                          :class="{ 'group-hover:hidden': settings.showSiteUrl }"
                        >
                          {{ item.description || (settings.showSiteUrl ? hostOf(item.url) : '') }}
                        </p>
                        <p
                          v-if="settings.showSiteUrl"
                          class="line-clamp-2 break-all font-mono text-[11px] text-primary"
                          :class="settings.showSiteDesc ? 'hidden group-hover:block' : ''"
                        >
                          {{ item.url.replace(/^https?:\/\//i, '').replace(/\/$/, '') }}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div
                    v-if="(settings.showSiteTags && item.tags.length > 0) || (settings.showClickCounts && item.clicks > 0)"
                    class="mt-2.5 flex min-w-0 flex-wrap items-center gap-1"
                  >
                    <template v-if="settings.showSiteTags">
                      <button
                        v-for="tag in item.tags.slice(0, 3)"
                        :key="tag"
                        type="button"
                        class="badge badge-ghost badge-xs hover:badge-primary transition-colors cursor-pointer"
                        @click.stop="activeTagFilter = activeTagFilter === tag ? '' : tag"
                      >
                        #{{ tag }}
                      </button>
                    </template>
                    <span
                      v-if="settings.showClickCounts && item.clicks > 0"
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
              >
                <div
                  v-for="item in itemsForCategory(cat.id)"
                  :key="item.id"
                  :draggable="settings.sortMode === 'manual' && !selectionMode"
                  class="group relative flex w-full flex-col items-center justify-center rounded-2xl border border-transparent p-1.5 text-center transition-all hover:z-20 hover:border-primary/30 hover:bg-base-200/75"
                  :class="{
                    'ring-2 ring-primary/60': dragOverItemId === item.id,
                    'ring-2 ring-primary bg-primary/12': selectionMode && isSelected(item.id),
                    'cursor-grab': settings.sortMode === 'manual' && !selectionMode,
                  }"
                  @dragstart="onDragStart(item, $event)"
                  @dragover="onDragOver(item, $event)"
                  @drop="onDrop(item, $event)"
                  @dragend="onDragEnd"
                >
                  <!-- Tile-style Floating Hover Bubble (1:1 Tile typography) -->
                  <div
                    v-if="settings.floatingIconLabels && !selectionMode"
                    class="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-72 -translate-x-1/2 rounded-xl border border-base-content/15 bg-base-100/95 p-3.5 text-left shadow-2xl backdrop-blur-xl opacity-0 scale-95 transition-all duration-150 group-hover:opacity-100 group-hover:scale-100"
                  >
                    <div class="flex items-start gap-3">
                      <div
                        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-base-content/10 bg-base-200/70 shadow-xs"
                        :style="iconBgStyle(item.icon)"
                      >
                        <img
                          v-if="item.icon"
                          :src="item.icon"
                          alt=""
                          class="h-6 w-6 rounded object-contain"
                        />
                        <Globe v-else class="h-5 w-5 opacity-60" />
                      </div>
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-sm font-semibold text-base-content">
                          {{ item.title }}
                        </div>
                        <p v-if="settings.showSiteDesc && item.description" class="mt-0.5 line-clamp-2 text-xs opacity-75">
                          {{ item.description }}
                        </p>
                        <p v-if="settings.showSiteUrl" class="mt-0.5 truncate font-mono text-xs text-primary">
                          {{ item.url.replace(/^https?:\/\//i, '').replace(/\/$/, '') }}
                        </p>
                      </div>
                    </div>
                    <div
                      v-if="(settings.showSiteTags && item.tags.length > 0) || (settings.showClickCounts && item.clicks > 0)"
                      class="mt-2.5 flex flex-wrap items-center gap-1"
                    >
                      <template v-if="settings.showSiteTags">
                        <span
                          v-for="tag in item.tags.slice(0, 3)"
                          :key="tag"
                          class="badge badge-ghost badge-xs"
                        >
                          #{{ tag }}
                        </span>
                      </template>
                      <span
                        v-if="settings.showClickCounts && item.clicks > 0"
                        class="badge badge-primary badge-soft badge-xs"
                      >
                        {{ item.clicks }}
                      </span>
                    </div>
                  </div>

                  <input
                    v-if="selectionMode"
                    type="checkbox"
                    class="checkbox checkbox-primary checkbox-xs absolute top-1.5 left-1.5 pointer-events-none"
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
                      <img
                        v-if="item.icon"
                        :src="item.icon"
                        alt=""
                        class="site-icon-img-grid rounded-lg object-contain"
                        :style="iconImgStyle(item.icon)"
                        loading="lazy"
                      />
                      <Globe v-else class="site-icon-img-grid opacity-60" />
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

              <!-- LIST VIEW (Left-aligned table headers + Mobile compact/scroll) -->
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
                        v-if="settings.showSiteUrl"
                        class="text-left"
                        :class="{ 'hidden sm:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        {{ t.table.url }}
                      </th>
                      <th
                        v-if="settings.showSiteDesc"
                        class="text-left"
                        :class="{ 'hidden md:table-cell': settings.mobileListMode === 'compact' }"
                      >
                        {{ t.table.description }}
                      </th>
                      <th
                        v-if="settings.showClickCounts"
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
                      v-for="item in itemsForCategory(cat.id)"
                      :key="item.id"
                      :draggable="settings.sortMode === 'manual' && inlineEditId !== item.id && !selectionMode"
                      class="hover:bg-base-200/50 transition-colors"
                      :class="{
                        'bg-primary/10': dragOverItemId === item.id || (selectionMode && isSelected(item.id)),
                        'cursor-pointer': selectionMode,
                      }"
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
                            <img
                              :src="item.icon"
                              alt=""
                              class="site-icon-img-sm shrink-0 rounded object-contain"
                              loading="lazy"
                            />
                          </span>
                          <img
                            v-else-if="item.icon"
                            :src="item.icon"
                            alt=""
                            class="site-icon-img-sm shrink-0 rounded object-contain"
                            loading="lazy"
                          />
                          <Globe v-else class="site-icon-img-sm shrink-0 opacity-60" />
                          <span class="font-medium whitespace-nowrap">{{ item.title }}</span>
                        </div>
                      </td>
                      <td
                        v-if="settings.showSiteUrl"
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
                        v-if="settings.showSiteDesc"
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
                        v-if="settings.showClickCounts"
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
                            @click="recordVisit(item)"
                          >
                            <ExternalLink class="h-3 w-3" />
                            <span>{{ t.table.launch }}</span>
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square"
                            :class="{ 'text-primary': item.pinned }"
                            @click="togglePin(item.id)"
                          >
                            <Pin class="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square"
                            :title="t.inlineEdit.toggle"
                            @click="startInlineEdit(item)"
                          >
                            <Pencil class="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs btn-square text-error"
                            @click="deleteItem(item.id)"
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
