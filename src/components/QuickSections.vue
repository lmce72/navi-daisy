<script setup lang="ts">
import {
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  History,
  Pencil,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  SquarePen,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { INBOX_CATEGORY_ID } from '../data/defaults'
import type { NavItem } from '../types/navigation'
import { parseIconSpec } from '../utils/iconStyle'
import SiteIcon from './SiteIcon.vue'
import type { SiteDraftPreset } from './SiteModal.vue'

const emit = defineEmits<{
  (e: 'edit-site', item: NavItem): void
  (e: 'add-pinned-site', draft: SiteDraftPreset): void
}>()

function iconBgStyle(icon?: string): Record<string, string> | undefined {
  const bg = parseIconSpec(icon).bg
  return bg ? { backgroundColor: bg } : undefined
}

const {
  items,
  settings,
  surfaceClass,
  pinnedItems,
  recentItems,
  frequentItems,
  hasBrowserHistory,
  historyRecentDomains,
  historyFrequentDomains,
  t,
  recordVisit,
  togglePin,
  isUrlCollected,
  collectUrlToInbox,
  getDiyStyleFor,
  getDiyHoverClassFor,
} = useNavigationStore()

const editingPinned = ref(false)
const pinSearchQuery = ref('')

const pinSearchCandidates = computed<NavItem[]>(() => {
  const q = pinSearchQuery.value.trim().toLowerCase()
  const unpinned = items.value.filter((i) => !i.pinned)
  if (!q) return unpinned.slice(0, 6)
  return unpinned
    .filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.url.toLowerCase().includes(q) ||
        (i.tags || []).some((tg) => tg.toLowerCase().includes(q)),
    )
    .slice(0, 8)
})

function togglePinnedEditor() {
  editingPinned.value = !editingPinned.value
  if (!editingPinned.value) pinSearchQuery.value = ''
}

function pinCandidate(item: NavItem) {
  togglePin(item.id)
}

const pinInputLooksLikeUrl = computed(() => {
  const raw = pinSearchQuery.value.trim()
  if (!raw || /\s/.test(raw)) return false
  return /^https?:\/\/.+/i.test(raw) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(raw)
})

function quickAddPinnedFromInput() {
  const raw = pinSearchQuery.value.trim()
  if (!raw) return
  if (pinInputLooksLikeUrl.value) {
    collectUrlToInbox({ url: raw, pinned: true })
    pinSearchQuery.value = ''
    return
  }
  // If user pressed Enter with a single matching candidate, pin it; otherwise open modal prefilled
  if (pinSearchCandidates.value.length === 1) {
    pinCandidate(pinSearchCandidates.value[0]!)
    pinSearchQuery.value = ''
    return
  }
  openPinnedModalFromInput()
}

function openPinnedModalFromInput() {
  const raw = pinSearchQuery.value.trim()
  const draft: SiteDraftPreset = {
    pinned: true,
    categoryId: INBOX_CATEGORY_ID,
  }
  if (raw) {
    if (pinInputLooksLikeUrl.value) {
      draft.url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    } else {
      draft.title = raw
    }
  }
  emit('add-pinned-site', draft)
}

function collectHistoryEntry(entry: { domain: string; title: string; url: string; icon: string }) {
  collectUrlToInbox({
    url: entry.url,
    title: entry.title || entry.domain,
    icon: entry.icon,
    pinned: false,
  })
}

const pinnedBodyRef = ref<HTMLElement | null>(null)
const frequentBodyRef = ref<HTMLElement | null>(null)
const recentBodyRef = ref<HTMLElement | null>(null)
const mergedBodyRef = ref<HTMLElement | null>(null)
const autoPinnedPageSize = ref(6)
const autoFrequentPageSize = ref(6)
const autoRecentPageSize = ref(6)

const activeHistoryStackTab = ref<'frequent' | 'recent'>('frequent')
const showMergedHistoryCard = computed(
  () =>
    settings.value.mergeFrequentRecentCard !== false &&
    settings.value.showFrequent &&
    settings.value.showRecent,
)

function setHistoryStackTab(tab: 'frequent' | 'recent') {
  activeHistoryStackTab.value = tab
}

function toggleHistoryStackTab() {
  activeHistoryStackTab.value = activeHistoryStackTab.value === 'frequent' ? 'recent' : 'frequent'
}

function computeThreeRowCapacity(
  el: HTMLElement | null,
  withVisits: boolean,
  showLabels = Boolean(settings.value.showSiteUrl),
): number {
  const manualCols = Number(settings.value.quickCardCols) || 0
  if (manualCols > 0) return manualCols * 3
  if (!el || typeof window === 'undefined') return 6
  const width = el.clientWidth
  if (width <= 0) return 6

  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  if (showLabels) {
    // Matches .quick-items-grid: minmax(9.5rem, 1fr), gap 0.45rem
    const minCell = 9.5 * rootPx
    const gap = 0.45 * rootPx
    const cols = Math.max(1, Math.floor((width + gap) / (minCell + gap)))
    return cols * 3
  }

  // Icon-only or icon + visit count mode (flex-wrap, gap-1.5 = 0.375rem)
  const gap = 0.375 * rootPx
  const firstBtn = el.querySelector('button, [data-ctx-site-id]') as HTMLElement | null
  let itemWidth = firstBtn && firstBtn.offsetWidth > 0 ? firstBtn.offsetWidth : 0
  if (itemWidth <= 0) {
    itemWidth = withVisits ? 3.8 * rootPx : 2.15 * rootPx
  }
  const cols = Math.max(1, Math.floor((width + gap) / (itemWidth + gap)))
  return Math.max(3, cols * 3)
}

function recalcAutoCapacities() {
  autoPinnedPageSize.value = computeThreeRowCapacity(
    pinnedBodyRef.value,
    false,
    settings.value.showPinnedLabels !== false,
  )
  const freqEl = showMergedHistoryCard.value ? mergedBodyRef.value : frequentBodyRef.value
  const recentEl = showMergedHistoryCard.value ? mergedBodyRef.value : recentBodyRef.value
  autoFrequentPageSize.value = computeThreeRowCapacity(
    freqEl,
    Boolean(settings.value.showClickCounts),
  )
  autoRecentPageSize.value = computeThreeRowCapacity(recentEl, false)
}

let resizeObserver: ResizeObserver | null = null

function rebindResizeObserver() {
  if (!resizeObserver) return
  resizeObserver.disconnect()
  if (pinnedBodyRef.value) resizeObserver.observe(pinnedBodyRef.value)
  if (frequentBodyRef.value) resizeObserver.observe(frequentBodyRef.value)
  if (recentBodyRef.value) resizeObserver.observe(recentBodyRef.value)
  if (mergedBodyRef.value) resizeObserver.observe(mergedBodyRef.value)
}

onMounted(() => {
  nextTick(recalcAutoCapacities)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      recalcAutoCapacities()
    })
    rebindResizeObserver()
  }
  window.addEventListener('resize', recalcAutoCapacities, { passive: true })
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', recalcAutoCapacities)
})

watch(
  () => [
    settings.value.showPinnedLabels,
    settings.value.showSiteUrl,
    settings.value.showClickCounts,
    settings.value.quickCardCols,
    settings.value.uiScale,
    settings.value.fontSize,
    settings.value.showPinned,
    settings.value.showFrequent,
    settings.value.showRecent,
    settings.value.mergeFrequentRecentCard,
    activeHistoryStackTab.value,
  ],
  () => {
    nextTick(() => {
      rebindResizeObserver()
      recalcAutoCapacities()
    })
  },
)

const isManualPageSize = computed(() => Number(settings.value.quickCardPageSize) > 0)
const manualCols = computed(() => Math.max(0, Math.min(12, Number(settings.value.quickCardCols) || 0)))

function adjustCols(delta: number) {
  const base = manualCols.value > 0 ? manualCols.value : settings.value.showSiteUrl ? 2 : 7
  settings.value.quickCardCols = Math.min(12, Math.max(1, base + delta))
}

function resetAutoCols() {
  settings.value.quickCardCols = 0
  nextTick(recalcAutoCapacities)
}

function cardItemsGridStyle(iconOnly: boolean): Record<string, string> | undefined {
  if (manualCols.value <= 0) return undefined
  return {
    display: 'grid',
    gridTemplateColumns: `repeat(${manualCols.value}, minmax(0, 1fr))`,
    gap: iconOnly ? '0.375rem' : '0.45rem',
    justifyItems: iconOnly ? 'center' : 'stretch',
  }
}
const pinnedPageSize = computed(() =>
  isManualPageSize.value
    ? Math.max(1, Number(settings.value.quickCardPageSize))
    : autoPinnedPageSize.value,
)
const frequentPageSize = computed(() =>
  isManualPageSize.value
    ? Math.max(1, Number(settings.value.quickCardPageSize))
    : autoFrequentPageSize.value,
)
const recentPageSize = computed(() =>
  isManualPageSize.value
    ? Math.max(1, Number(settings.value.quickCardPageSize))
    : autoRecentPageSize.value,
)

const pinnedPage = ref(1)
const frequentPage = ref(1)
const recentPage = ref(1)
const openCardSettings = ref<'pinned' | 'frequent' | 'recent' | 'historyStack' | null>(null)

function commitPageInput(target: 'pinned' | 'frequent' | 'recent', e: Event) {
  const input = e.target as HTMLInputElement
  const raw = Number.parseInt(input.value.trim(), 10)
  const max =
    target === 'pinned'
      ? pinnedTotalPages.value
      : target === 'frequent'
        ? frequentTotalPages.value
        : recentTotalPages.value
  const current =
    target === 'pinned'
      ? pinnedPage.value
      : target === 'frequent'
        ? frequentPage.value
        : recentPage.value
  const next = Number.isFinite(raw) ? Math.min(max, Math.max(1, raw)) : current
  if (target === 'pinned') pinnedPage.value = next
  else if (target === 'frequent') frequentPage.value = next
  else recentPage.value = next
  input.value = String(next)
}

function adjustPageSize(delta: number, currentEffective: number) {
  const next = Math.min(60, Math.max(1, currentEffective + delta))
  settings.value.quickCardPageSize = next
}

function resetAutoPageSize() {
  settings.value.quickCardPageSize = 0
  nextTick(recalcAutoCapacities)
}

const pinnedTotalPages = computed(() => Math.max(1, Math.ceil(pinnedItems.value.length / pinnedPageSize.value)))
const pagedPinned = computed(() => {
  const start = (pinnedPage.value - 1) * pinnedPageSize.value
  return pinnedItems.value.slice(start, start + pinnedPageSize.value)
})

const activeFrequentCount = computed(() =>
  hasBrowserHistory.value ? historyFrequentDomains.value.length : frequentItems.value.length,
)
const frequentTotalPages = computed(() =>
  Math.max(1, Math.ceil(activeFrequentCount.value / frequentPageSize.value)),
)
const pagedHistoryFrequent = computed(() => {
  const start = (frequentPage.value - 1) * frequentPageSize.value
  return historyFrequentDomains.value.slice(start, start + frequentPageSize.value)
})
const pagedFrequentItems = computed(() => {
  const start = (frequentPage.value - 1) * frequentPageSize.value
  return frequentItems.value.slice(start, start + frequentPageSize.value)
})

const activeRecentCount = computed(() =>
  hasBrowserHistory.value ? historyRecentDomains.value.length : recentItems.value.length,
)
const recentTotalPages = computed(() =>
  Math.max(1, Math.ceil(activeRecentCount.value / recentPageSize.value)),
)
const pagedHistoryRecent = computed(() => {
  const start = (recentPage.value - 1) * recentPageSize.value
  return historyRecentDomains.value.slice(start, start + recentPageSize.value)
})
const pagedRecentItems = computed(() => {
  const start = (recentPage.value - 1) * recentPageSize.value
  return recentItems.value.slice(start, start + recentPageSize.value)
})

watch(pinnedTotalPages, (max) => {
  if (pinnedPage.value > max) pinnedPage.value = max
})
watch(frequentTotalPages, (max) => {
  if (frequentPage.value > max) frequentPage.value = max
})
watch(recentTotalPages, (max) => {
  if (recentPage.value > max) recentPage.value = max
})

const enabledCount = computed(
  () =>
    (settings.value.showPinned ? 1 : 0) +
    (settings.value.showFrequent ? 1 : 0) +
    (settings.value.showRecent ? 1 : 0),
)

function openItem(item: NavItem) {
  recordVisit(item)
}

function openUrl(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div v-if="enabledCount > 0" class="contents">
    <!-- 1. Pinned -->
    <div
      v-if="settings.showPinned"
      data-diy-id="quick-pinned"
      data-diy-group="quick-cards"
      :data-diy-label="settings.locale === 'zh' ? '固定置顶卡片' : 'Pinned Card'"
      :data-diy-group-label="settings.locale === 'zh' ? '快捷访问卡片' : 'Quick Access Cards'"
      class="card group/qcard relative overflow-visible border border-base-content/10 shadow-sm hover:z-20"
      :class="[surfaceClass, openCardSettings === 'pinned' ? 'z-30' : '', getDiyHoverClassFor('quick-pinned', 'quick-cards')]"
      :style="getDiyStyleFor('quick-pinned', 'quick-cards')"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex min-w-0 items-center">
          <h2 class="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            <Pin class="h-3.5 w-3.5 shrink-0 text-primary" />
            <span class="truncate">{{ t.sections.pinned }}</span>
            <span v-if="settings.showQuickCardBadges !== false" class="badge badge-ghost badge-xs shrink-0">
              {{ pinnedItems.length }}
            </span>
          </h2>
        </div>

        <!-- Zero-footprint Floating Hover Action Pill (reveals only when hovering the top-right button zone) -->
        <div
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 text-xs font-medium tabular-nums shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            editingPinned || openCardSettings === 'pinned'
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
            <template v-if="pinnedTotalPages > 1">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="pinnedPage <= 1"
                @click="pinnedPage--"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
              <span class="inline-flex items-center px-0.5 opacity-90">
                <input
                  type="text"
                  inputmode="numeric"
                  :value="pinnedPage"
                  class="w-6 rounded-md bg-transparent px-0.5 text-center text-xs font-medium tabular-nums transition-colors hover:bg-base-content/10 focus:bg-base-100/80 focus:outline-none focus:ring-1 focus:ring-primary/50"
                  :aria-label="settings.locale === 'zh' ? '跳转页码' : 'Jump to page'"
                  @focus="($event.target as HTMLInputElement).select()"
                  @keydown.enter="commitPageInput('pinned', $event); ($event.target as HTMLInputElement).blur()"
                  @blur="commitPageInput('pinned', $event)"
                />
                <span class="opacity-65">/{{ pinnedTotalPages }}</span>
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="pinnedPage >= pinnedTotalPages"
                @click="pinnedPage++"
              >
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </template>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :class="editingPinned ? 'bg-primary/15 text-primary' : 'opacity-75 hover:opacity-100'"
              :title="settings.locale === 'zh' ? '编辑固定置顶' : 'Edit Pinned'"
              @click="togglePinnedEditor"
            >
              <Check v-if="editingPinned" class="h-3.5 w-3.5" />
              <Pencil v-else class="h-3.5 w-3.5" />
            </button>

            <!-- Inline Quick Customize Popover for Pinned -->
            <div class="relative">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :class="openCardSettings === 'pinned' ? 'bg-primary/15 text-primary' : 'opacity-75 hover:opacity-100'"
                :title="settings.locale === 'zh' ? '自定义视图' : 'Customize View'"
                @click.stop="openCardSettings = openCardSettings === 'pinned' ? null : 'pinned'"
              >
                <SlidersHorizontal class="h-3.5 w-3.5" />
              </button>
              <div
                v-if="openCardSettings === 'pinned'"
                class="fixed inset-0 z-20"
                @click="openCardSettings = null"
              />
              <div
                v-if="openCardSettings === 'pinned'"
                class="absolute right-0 top-full z-30 mt-1.5 w-52 space-y-2 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
                @click.stop
              >
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示网站名称' : 'Show Site Name' }}</span>
                  <input v-model="settings.showPinnedLabels" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示数量徽章' : 'Show Count Badge' }}</span>
                  <input v-model="settings.showQuickCardBadges" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                  <div class="flex items-center gap-1">
                    <span>{{ settings.locale === 'zh' ? '每行列数' : 'Per Row' }}</span>
                    <button
                      v-if="manualCols > 0"
                      type="button"
                      class="badge badge-primary badge-soft badge-xs cursor-pointer"
                      @click="resetAutoCols"
                    >
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </button>
                    <span v-else class="badge badge-ghost badge-xs opacity-70">
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(-1)">-</button>
                    <span class="w-6 text-center font-medium">{{ manualCols > 0 ? manualCols : '-' }}</span>
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(1)">+</button>
                  </div>
                </div>
                <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                  <div class="flex items-center gap-1">
                    <span>{{ settings.locale === 'zh' ? '每页条数' : 'Per Page' }}</span>
                    <button
                      v-if="isManualPageSize"
                      type="button"
                      class="badge badge-primary badge-soft badge-xs cursor-pointer"
                      :title="settings.locale === 'zh' ? '恢复自动计算 3 行容量' : 'Reset to auto 3-row capacity'"
                      @click="resetAutoPageSize"
                    >
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </button>
                    <span v-else class="badge badge-ghost badge-xs opacity-70">
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustPageSize(-1, pinnedPageSize)">-</button>
                    <span class="w-6 text-center font-medium">{{ pinnedPageSize }}</span>
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustPageSize(1, pinnedPageSize)">+</button>
                  </div>
                </div>
              </div>
            </div>
        </div>

        <!-- Inline Search-to-Pin & Quick-Add Box (visible in edit mode) -->
        <div
          v-if="editingPinned"
          class="mb-2.5 space-y-1.5 rounded-xl border border-base-content/15 bg-base-100/90 p-2 text-xs shadow-sm"
        >
          <div class="flex items-center gap-1 rounded-lg border border-base-content/15 bg-base-200/60 px-2 py-1">
            <Search class="h-3.5 w-3.5 shrink-0 opacity-55" />
            <input
              v-model="pinSearchQuery"
              type="text"
              class="w-full min-w-0 bg-transparent text-xs outline-none"
              :placeholder="
                settings.locale === 'zh'
                  ? '搜站点置顶，或输入网址回车速加至 Inbox…'
                  : 'Search to pin, or paste URL + Enter to quick-add…'
              "
              @keydown.enter.prevent="quickAddPinnedFromInput"
            />
            <button
              v-if="pinSearchQuery"
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-5 w-5 min-h-0 opacity-60 hover:opacity-100"
              @click="pinSearchQuery = ''"
            >
              <X class="h-3 w-3" />
            </button>
            <button
              v-if="pinInputLooksLikeUrl"
              type="button"
              class="btn btn-primary btn-xs h-5 min-h-0 gap-0.5 rounded-md px-1.5 text-[11px]"
              :title="settings.locale === 'zh' ? '一键添加到 Inbox 并置顶' : 'Quick add to Inbox & pin'"
              @click="quickAddPinnedFromInput"
            >
              <Plus class="h-3 w-3" />
              <span>{{ settings.locale === 'zh' ? '速加' : 'Add' }}</span>
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-5 w-5 min-h-0 text-primary opacity-80 hover:bg-primary/15 hover:opacity-100"
              :title="settings.locale === 'zh' ? '弹出窗口编辑并添加置顶网站' : 'Open full editor to add pinned site'"
              @click="openPinnedModalFromInput"
            >
              <SquarePen class="h-3.5 w-3.5" />
            </button>
          </div>
          <div v-if="pinSearchCandidates.length > 0" class="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
            <button
              v-for="cand in pinSearchCandidates"
              :key="cand.id"
              type="button"
              class="btn btn-ghost btn-xs h-6 min-h-0 max-w-full gap-1 rounded-full border border-base-content/10 bg-base-200/70 px-2 font-normal hover:border-primary/45 hover:bg-primary/15"
              @click="pinCandidate(cand)"
            >
              <SiteIcon :icon="cand.icon" :url="cand.url" img-class="h-3 w-3 rounded object-contain shrink-0" tone="solid" />
              <span class="max-w-28 truncate text-[11px]">{{ cand.title }}</span>
              <Plus class="h-3 w-3 shrink-0 text-primary" />
            </button>
          </div>
          <div v-else class="flex items-center justify-between gap-2 px-1 py-0.5 text-[11px] opacity-65">
            <span>
              {{
                pinInputLooksLikeUrl
                  ? settings.locale === 'zh'
                    ? '按回车或点击「速加」立即加入 Inbox 并置顶'
                    : 'Press Enter or Add to save to Inbox & pin'
                  : settings.locale === 'zh'
                    ? '未找到未置顶站点，可点右侧弹窗图标新建'
                    : 'No unpinned match — click editor icon to create'
              }}
            </span>
          </div>
        </div>

        <div
          v-if="pagedPinned.length > 0"
          ref="pinnedBodyRef"
          :class="settings.showPinnedLabels !== false ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
          :style="cardItemsGridStyle(settings.showPinnedLabels === false)"
        >
          <div
            v-for="item in pagedPinned"
            :key="item.id"
            :data-ctx-site-id="item.id"
            class="group flex items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/60 min-h-8 transition-colors hover:border-primary/40 hover:bg-primary/10"
            :class="[
              settings.showPinnedLabels !== false ? 'px-2.5 py-1.5' : 'px-2 py-1.5 tooltip tooltip-bottom',
            ]"
            :data-tip="settings.showPinnedLabels === false ? item.title : undefined"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              @click="editingPinned ? emit('edit-site', item) : openItem(item)"
            >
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
              <span
                v-if="settings.showPinnedLabels !== false"
                class="min-w-0 flex-1 truncate text-left text-xs font-medium"
              >
                {{ item.title }}
              </span>
            </button>
            <template v-if="editingPinned">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-5 w-5 min-h-0 opacity-70 hover:opacity-100"
                :title="t.editSite"
                @click.stop="emit('edit-site', item)"
              >
                <Pencil class="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-5 w-5 min-h-0 text-error opacity-75 hover:opacity-100"
                :title="settings.locale === 'zh' ? '取消置顶' : 'Unpin'"
                @click.stop="togglePin(item.id)"
              >
                <X class="h-3 w-3" />
              </button>
            </template>
          </div>
        </div>
        <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
      </div>
    </div>

    <!-- 2A. Merged Stackable Card: Most Frequent ↔ Recently Visited -->
    <div
      v-if="showMergedHistoryCard"
      data-diy-id="quick-history-stack"
      data-diy-group="quick-cards"
      :data-diy-label="settings.locale === 'zh' ? '最常/最近访问叠卡' : 'Frequent / Recent Stack Card'"
      :data-diy-group-label="settings.locale === 'zh' ? '快捷访问卡片' : 'Quick Access Cards'"
      class="card group/qcard relative overflow-visible border border-base-content/10 shadow-sm hover:z-20"
      :class="[surfaceClass, openCardSettings === 'historyStack' ? 'z-30' : '', getDiyHoverClassFor('quick-history-stack', 'quick-cards')]"
      :style="getDiyStyleFor('quick-history-stack', 'quick-cards')"
    >
      <div class="card-body flex flex-col p-4">
        <!-- Header: Clickable to flip between Frequent & Recent -->
        <div class="mb-2 flex min-w-0 items-center">
          <button
            type="button"
            class="flex min-w-0 items-center gap-1.5 text-left text-sm font-semibold transition-opacity hover:opacity-80"
            :title="
              activeHistoryStackTab === 'frequent'
                ? settings.locale === 'zh'
                  ? '点击翻页至「最近访问」'
                  : 'Click to flip to Recently Visited'
                : settings.locale === 'zh'
                  ? '点击翻页至「最常访问」'
                  : 'Click to flip to Most Frequent'
            "
            @click="toggleHistoryStackTab"
          >
            <Flame
              v-if="activeHistoryStackTab === 'frequent'"
              class="h-3.5 w-3.5 shrink-0 text-accent"
            />
            <Clock v-else class="h-3.5 w-3.5 shrink-0 text-secondary" />
            <span class="truncate">
              {{ activeHistoryStackTab === 'frequent' ? t.sections.frequent : t.sections.recent }}
            </span>
            <template v-if="settings.showQuickCardBadges !== false">
              <span
                v-if="hasBrowserHistory"
                class="badge badge-soft badge-xs shrink-0 gap-1"
                :class="activeHistoryStackTab === 'frequent' ? 'badge-accent' : 'badge-secondary'"
                :title="t.sections.fromHistory"
              >
                <History class="h-3 w-3" />
                {{ activeHistoryStackTab === 'frequent' ? activeFrequentCount : activeRecentCount }}
              </span>
              <span v-else class="badge badge-ghost badge-xs shrink-0">
                {{ activeHistoryStackTab === 'frequent' ? activeFrequentCount : activeRecentCount }}
              </span>
            </template>
          </button>
        </div>

        <!-- Zero-footprint Floating Hover Action Pill (reveals only when hovering the top-right button zone) -->
        <div
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 text-xs font-medium tabular-nums shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            openCardSettings === 'historyStack'
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
          <!-- Flip between Frequent & Recent -->
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :class="activeHistoryStackTab === 'frequent' ? 'text-accent' : 'text-secondary'"
            :title="
              settings.locale === 'zh'
                ? '翻页切换：最常访问 ↔ 最近访问'
                : 'Flip card: Frequent ↔ Recent'
            "
            @click="toggleHistoryStackTab"
          >
            <ArrowLeftRight class="h-3.5 w-3.5" />
          </button>

          <!-- In-tab pagination -->
          <div
            v-if="
              (activeHistoryStackTab === 'frequent' ? frequentTotalPages : recentTotalPages) > 1
            "
            class="flex items-center gap-0.5 text-xs font-medium tabular-nums"
          >
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :disabled="
                activeHistoryStackTab === 'frequent' ? frequentPage <= 1 : recentPage <= 1
              "
              @click="activeHistoryStackTab === 'frequent' ? frequentPage-- : recentPage--"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </button>
            <span class="inline-flex items-center px-0.5 opacity-90">
              <input
                type="text"
                inputmode="numeric"
                :value="activeHistoryStackTab === 'frequent' ? frequentPage : recentPage"
                class="w-6 rounded-md bg-transparent px-0.5 text-center text-xs font-medium tabular-nums transition-colors hover:bg-base-content/10 focus:bg-base-100/80 focus:outline-none focus:ring-1 focus:ring-primary/50"
                :aria-label="settings.locale === 'zh' ? '跳转页码' : 'Jump to page'"
                @focus="($event.target as HTMLInputElement).select()"
                @keydown.enter="
                  commitPageInput(activeHistoryStackTab, $event);
                  ($event.target as HTMLInputElement).blur()
                "
                @blur="commitPageInput(activeHistoryStackTab, $event)"
              />
              <span class="opacity-65">
                /{{ activeHistoryStackTab === 'frequent' ? frequentTotalPages : recentTotalPages }}
              </span>
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :disabled="
                activeHistoryStackTab === 'frequent'
                  ? frequentPage >= frequentTotalPages
                  : recentPage >= recentTotalPages
              "
              @click="activeHistoryStackTab === 'frequent' ? frequentPage++ : recentPage++"
            >
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

          <!-- Inline Quick Customize Popover -->
          <div class="relative">
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :class="openCardSettings === 'historyStack' ? 'bg-primary/15 text-primary' : 'opacity-75 hover:opacity-100'"
              :title="settings.locale === 'zh' ? '自定义视图' : 'Customize view'"
              @click.stop="openCardSettings = openCardSettings === 'historyStack' ? null : 'historyStack'"
            >
              <SlidersHorizontal class="h-3.5 w-3.5" />
            </button>
            <div
              v-if="openCardSettings === 'historyStack'"
              class="fixed inset-0 z-20"
              @click="openCardSettings = null"
            />
            <div
              v-if="openCardSettings === 'historyStack'"
              class="absolute right-0 top-full z-30 mt-1.5 w-56 space-y-2 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
              @click.stop
            >
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span class="font-medium">
                  {{ settings.locale === 'zh' ? '合并最常/最近为单卡' : 'Merge Frequent & Recent' }}
                </span>
                <input
                  v-model="settings.mergeFrequentRecentCard"
                  type="checkbox"
                  class="toggle toggle-primary toggle-xs"
                />
              </label>
              <div class="border-t border-base-content/10 pt-2 space-y-2">
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示访问次数' : 'Show visits' }}</span>
                  <input v-model="settings.showClickCounts" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示网站名称' : 'Show site name' }}</span>
                  <input v-model="settings.showSiteUrl" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示数量徽章' : 'Show count badge' }}</span>
                  <input v-model="settings.showQuickCardBadges" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示已收录标记' : 'Show saved mark' }}</span>
                  <input v-model="settings.showCollectedBadge" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
              </div>
              <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <div class="flex items-center gap-1">
                  <span class="opacity-75">{{ settings.locale === 'zh' ? '每行列数' : 'Per row' }}</span>
                  <button
                    v-if="manualCols > 0"
                    type="button"
                    class="badge badge-primary badge-soft badge-xs cursor-pointer"
                    @click="resetAutoCols"
                  >
                    {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                  </button>
                  <span v-else class="badge badge-ghost badge-xs">
                    {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                  </span>
                </div>
                <div class="flex items-center gap-1 tabular-nums">
                  <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(-1)">-</button>
                  <span class="w-6 text-center font-semibold">{{ manualCols > 0 ? manualCols : '-' }}</span>
                  <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(1)">+</button>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <div class="flex items-center gap-1">
                  <span class="opacity-75">{{ settings.locale === 'zh' ? '每页条数' : 'Per page' }}</span>
                  <button
                    v-if="isManualPageSize"
                    type="button"
                    class="badge badge-primary badge-soft badge-xs cursor-pointer"
                    @click="resetAutoPageSize"
                  >
                    {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                  </button>
                  <span v-else class="badge badge-ghost badge-xs">
                    {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                  </span>
                </div>
                <div class="flex items-center gap-1 tabular-nums">
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                    @click="
                      adjustPageSize(
                        -1,
                        activeHistoryStackTab === 'frequent' ? frequentPageSize : recentPageSize,
                      )
                    "
                  >
                    -
                  </button>
                  <span class="w-6 text-center font-semibold">
                    {{ activeHistoryStackTab === 'frequent' ? frequentPageSize : recentPageSize }}
                  </span>
                  <button
                    type="button"
                    class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                    @click="
                      adjustPageSize(
                        1,
                        activeHistoryStackTab === 'frequent' ? frequentPageSize : recentPageSize,
                      )
                    "
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Stacked Body (Flips smoothly between Frequent & Recent) -->
        <div ref="mergedBodyRef" class="flex-1">
          <Transition name="quick-stack-fade" mode="out-in">
            <!-- Tab 1: Frequent -->
            <div v-if="activeHistoryStackTab === 'frequent'" key="stack-frequent">
              <div
                v-if="hasBrowserHistory && pagedHistoryFrequent.length > 0"
                :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
                :style="cardItemsGridStyle(!settings.showSiteUrl)"
              >
                <div
                  v-for="entry in pagedHistoryFrequent"
                  :key="entry.domain"
                  class="group relative flex items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/60 min-h-8 transition-colors hover:border-accent/40 hover:bg-accent/10"
                  :class="settings.showSiteUrl ? 'w-full min-w-0 px-2.5 py-1.5' : 'px-2 py-1.5 justify-center tooltip tooltip-top'"
                  :data-tip="!settings.showSiteUrl ? `${entry.domain} (${entry.visits})` : undefined"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    :class="{ 'justify-center': !settings.showSiteUrl }"
                    @click="openUrl(entry.url)"
                  >
                    <SiteIcon
                      :icon="entry.icon"
                      :url="entry.url"
                      img-class="h-4 w-4 shrink-0 rounded object-contain"
                      tone="solid"
                    />
                    <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
                    <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ entry.visits }}</span>
                  </button>
                  <button
                    v-if="!isUrlCollected(entry.url) || settings.showCollectedBadge"
                    type="button"
                    class="btn btn-ghost btn-xs btn-circle shrink-0 transition-opacity"
                    :class="[
                      settings.showSiteUrl
                        ? 'h-5 w-5 min-h-0'
                        : 'absolute -top-1.5 -right-1.5 z-10 h-4 w-4 min-h-0 border border-base-content/15 bg-base-100/95 shadow-xs',
                      isUrlCollected(entry.url)
                        ? 'text-success opacity-75'
                        : 'text-primary opacity-0 group-hover:opacity-100 focus:opacity-100',
                    ]"
                    :title="
                      isUrlCollected(entry.url)
                        ? settings.locale === 'zh'
                          ? '已收录至导航页'
                          : 'Already in bookmarks'
                        : settings.locale === 'zh'
                          ? '一键收录至 Inbox'
                          : 'Save to Inbox'
                    "
                    @click.stop="collectHistoryEntry(entry)"
                  >
                    <Check v-if="isUrlCollected(entry.url)" class="h-3 w-3" />
                    <BookmarkPlus v-else class="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div
                v-else-if="pagedFrequentItems.length > 0"
                :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
                :style="cardItemsGridStyle(!settings.showSiteUrl)"
              >
                <button
                  v-for="item in pagedFrequentItems"
                  :key="item.id"
                  :data-ctx-site-id="item.id"
                  type="button"
                  class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 font-normal hover:border-accent/40 hover:bg-accent/10"
                  :class="settings.showSiteUrl ? 'w-full min-w-0 justify-start px-2.5 py-1.5' : 'px-2 py-1.5 tooltip tooltip-top'"
                  :data-tip="!settings.showSiteUrl ? `${item.title} (${item.clicks})` : undefined"
                  @click="openItem(item)"
                >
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
                  <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
                  <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ item.clicks }}</span>
                </button>
              </div>

              <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
            </div>

            <!-- Tab 2: Recent -->
            <div v-else key="stack-recent">
              <div
                v-if="hasBrowserHistory && pagedHistoryRecent.length > 0"
                :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
                :style="cardItemsGridStyle(!settings.showSiteUrl)"
              >
                <div
                  v-for="entry in pagedHistoryRecent"
                  :key="entry.domain"
                  class="group relative flex items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/60 min-h-8 transition-colors hover:border-secondary/40 hover:bg-secondary/10"
                  :class="settings.showSiteUrl ? 'w-full min-w-0 px-2.5 py-1.5' : 'px-2 py-1.5 justify-center tooltip tooltip-top'"
                  :data-tip="!settings.showSiteUrl ? entry.domain : undefined"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    :class="{ 'justify-center': !settings.showSiteUrl }"
                    @click="openUrl(entry.url)"
                  >
                    <SiteIcon
                      :icon="entry.icon"
                      :url="entry.url"
                      img-class="h-4 w-4 shrink-0 rounded object-contain"
                      tone="solid"
                    />
                    <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
                  </button>
                  <button
                    v-if="!isUrlCollected(entry.url) || settings.showCollectedBadge"
                    type="button"
                    class="btn btn-ghost btn-xs btn-circle shrink-0 transition-opacity"
                    :class="[
                      settings.showSiteUrl
                        ? 'h-5 w-5 min-h-0'
                        : 'absolute -top-1.5 -right-1.5 z-10 h-4 w-4 min-h-0 border border-base-content/15 bg-base-100/95 shadow-xs',
                      isUrlCollected(entry.url)
                        ? 'text-success opacity-75'
                        : 'text-primary opacity-0 group-hover:opacity-100 focus:opacity-100',
                    ]"
                    :title="
                      isUrlCollected(entry.url)
                        ? settings.locale === 'zh'
                          ? '已收录至导航页'
                          : 'Already in bookmarks'
                        : settings.locale === 'zh'
                          ? '一键收录至 Inbox'
                          : 'Save to Inbox'
                    "
                    @click.stop="collectHistoryEntry(entry)"
                  >
                    <Check v-if="isUrlCollected(entry.url)" class="h-3 w-3" />
                    <BookmarkPlus v-else class="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div
                v-else-if="pagedRecentItems.length > 0"
                :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
                :style="cardItemsGridStyle(!settings.showSiteUrl)"
              >
                <button
                  v-for="item in pagedRecentItems"
                  :key="item.id"
                  :data-ctx-site-id="item.id"
                  type="button"
                  class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 font-normal hover:border-secondary/40 hover:bg-secondary/10"
                  :class="settings.showSiteUrl ? 'w-full min-w-0 justify-start px-2.5 py-1.5' : 'px-2 py-1.5 tooltip tooltip-top'"
                  :data-tip="!settings.showSiteUrl ? item.title : undefined"
                  @click="openItem(item)"
                >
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
                  <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
                </button>
              </div>

              <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
            </div>
          </Transition>
        </div>

        <!-- Bottom Stack Indicator Dots (Frequent ↔ Recent) -->
        <div class="mt-auto flex items-center justify-center gap-1.5 pt-2">
          <button
            type="button"
            class="h-1.5 rounded-full transition-all"
            :class="
              activeHistoryStackTab === 'frequent'
                ? 'w-4 bg-accent'
                : 'w-1.5 bg-base-content/25 hover:bg-base-content/50'
            "
            :title="t.sections.frequent"
            @click="setHistoryStackTab('frequent')"
          />
          <button
            type="button"
            class="h-1.5 rounded-full transition-all"
            :class="
              activeHistoryStackTab === 'recent'
                ? 'w-4 bg-secondary'
                : 'w-1.5 bg-base-content/25 hover:bg-base-content/50'
            "
            :title="t.sections.recent"
            @click="setHistoryStackTab('recent')"
          />
        </div>
      </div>
    </div>

    <!-- 2. Most Frequent (Unmerged standalone card) -->
    <div
      v-if="settings.showFrequent && !showMergedHistoryCard"
      data-diy-id="quick-frequent"
      data-diy-group="quick-cards"
      :data-diy-label="settings.locale === 'zh' ? '最常访问卡片' : 'Most Frequent Card'"
      :data-diy-group-label="settings.locale === 'zh' ? '快捷访问卡片' : 'Quick Access Cards'"
      class="card group/qcard relative overflow-visible border border-base-content/10 shadow-sm hover:z-20"
      :class="[surfaceClass, openCardSettings === 'frequent' ? 'z-30' : '', getDiyHoverClassFor('quick-frequent', 'quick-cards')]"
      :style="getDiyStyleFor('quick-frequent', 'quick-cards')"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex min-w-0 items-center">
          <h2 class="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            <Flame class="h-3.5 w-3.5 shrink-0 text-accent" />
            <span class="truncate">{{ t.sections.frequent }}</span>
            <template v-if="settings.showQuickCardBadges !== false">
              <span
                v-if="hasBrowserHistory"
                class="badge badge-accent badge-soft badge-xs shrink-0 gap-1"
                :title="t.sections.fromHistory"
              >
                <History class="h-3 w-3" />
                {{ activeFrequentCount }}
              </span>
              <span v-else class="badge badge-ghost badge-xs shrink-0">{{ activeFrequentCount }}</span>
            </template>
          </h2>
        </div>

        <!-- Zero-footprint Floating Hover Action Pill (reveals only when hovering the top-right button zone) -->
        <div
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 text-xs font-medium tabular-nums shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            openCardSettings === 'frequent'
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
            <div v-if="frequentTotalPages > 1" class="flex items-center gap-0.5 text-xs font-medium tabular-nums">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="frequentPage <= 1"
                @click="frequentPage--"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
              <span class="inline-flex items-center px-0.5 opacity-90">
                <input
                  type="text"
                  inputmode="numeric"
                  :value="frequentPage"
                  class="w-6 rounded-md bg-transparent px-0.5 text-center text-xs font-medium tabular-nums transition-colors hover:bg-base-content/10 focus:bg-base-100/80 focus:outline-none focus:ring-1 focus:ring-primary/50"
                  :aria-label="settings.locale === 'zh' ? '跳转页码' : 'Jump to page'"
                  @focus="($event.target as HTMLInputElement).select()"
                  @keydown.enter="commitPageInput('frequent', $event); ($event.target as HTMLInputElement).blur()"
                  @blur="commitPageInput('frequent', $event)"
                />
                <span class="opacity-65">/{{ frequentTotalPages }}</span>
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="frequentPage >= frequentTotalPages"
                @click="frequentPage++"
              >
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>

            <!-- Inline Quick Customize Popover -->
            <div class="relative">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :class="openCardSettings === 'frequent' ? 'bg-primary/15 text-primary' : 'opacity-75 hover:opacity-100'"
                :title="settings.locale === 'zh' ? '自定义视图' : 'Customize view'"
                @click.stop="openCardSettings = openCardSettings === 'frequent' ? null : 'frequent'"
              >
                <SlidersHorizontal class="h-3.5 w-3.5" />
              </button>
              <div
                v-if="openCardSettings === 'frequent'"
                class="fixed inset-0 z-20"
                @click="openCardSettings = null"
              />
              <div
                v-if="openCardSettings === 'frequent'"
                class="absolute right-0 top-full z-30 mt-1.5 w-56 space-y-2 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
                @click.stop
              >
                <label v-if="settings.showRecent" class="flex cursor-pointer items-center justify-between gap-2 border-b border-base-content/10 pb-2">
                  <span class="font-medium">
                    {{ settings.locale === 'zh' ? '合并最常/最近为单卡' : 'Merge Frequent & Recent' }}
                  </span>
                  <input
                    v-model="settings.mergeFrequentRecentCard"
                    type="checkbox"
                    class="toggle toggle-primary toggle-xs"
                  />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示访问次数' : 'Show visits' }}</span>
                  <input v-model="settings.showClickCounts" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示网站名称' : 'Show site name' }}</span>
                  <input v-model="settings.showSiteUrl" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示数量徽章' : 'Show count badge' }}</span>
                  <input v-model="settings.showQuickCardBadges" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示已收录标记' : 'Show saved mark' }}</span>
                  <input v-model="settings.showCollectedBadge" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                  <div class="flex items-center gap-1">
                    <span class="opacity-75">{{ settings.locale === 'zh' ? '每行列数' : 'Per row' }}</span>
                    <button
                      v-if="manualCols > 0"
                      type="button"
                      class="badge badge-primary badge-soft badge-xs cursor-pointer"
                      @click="resetAutoCols"
                    >
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </button>
                    <span v-else class="badge badge-ghost badge-xs">
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(-1)">-</button>
                    <span class="w-6 text-center font-semibold">{{ manualCols > 0 ? manualCols : '-' }}</span>
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(1)">+</button>
                  </div>
                </div>
                <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                  <div class="flex items-center gap-1">
                    <span class="opacity-75">{{ settings.locale === 'zh' ? '每页条数' : 'Per page' }}</span>
                    <button
                      v-if="isManualPageSize"
                      type="button"
                      class="badge badge-primary badge-soft badge-xs cursor-pointer"
                      @click="resetAutoPageSize"
                    >
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </button>
                    <span v-else class="badge badge-ghost badge-xs">
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustPageSize(-1, frequentPageSize)">-</button>
                    <span class="w-6 text-center font-semibold">{{ frequentPageSize }}</span>
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustPageSize(1, frequentPageSize)">+</button>
                  </div>
                </div>
              </div>
            </div>
        </div>

        <div ref="frequentBodyRef">
          <div
            v-if="hasBrowserHistory && pagedHistoryFrequent.length > 0"
            :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
            :style="cardItemsGridStyle(!settings.showSiteUrl)"
          >
          <div
            v-for="entry in pagedHistoryFrequent"
            :key="entry.domain"
            class="group relative flex items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/60 min-h-8 transition-colors hover:border-accent/40 hover:bg-accent/10"
            :class="settings.showSiteUrl ? 'w-full min-w-0 px-2.5 py-1.5' : 'px-2 py-1.5 justify-center tooltip tooltip-top'"
            :data-tip="!settings.showSiteUrl ? `${entry.domain} (${entry.visits})` : undefined"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              :class="{ 'justify-center': !settings.showSiteUrl }"
              @click="openUrl(entry.url)"
            >
              <SiteIcon
                :icon="entry.icon"
                :url="entry.url"
                img-class="h-4 w-4 shrink-0 rounded object-contain"
                tone="solid"
              />
              <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
              <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ entry.visits }}</span>
            </button>
            <button
              v-if="!isUrlCollected(entry.url) || settings.showCollectedBadge"
              type="button"
              class="btn btn-ghost btn-xs btn-circle shrink-0 transition-opacity"
              :class="[
                settings.showSiteUrl
                  ? 'h-5 w-5 min-h-0'
                  : 'absolute -top-1.5 -right-1.5 z-10 h-4 w-4 min-h-0 border border-base-content/15 bg-base-100/95 shadow-xs',
                isUrlCollected(entry.url)
                  ? 'text-success opacity-75'
                  : 'text-primary opacity-0 group-hover:opacity-100 focus:opacity-100',
              ]"
              :title="
                isUrlCollected(entry.url)
                  ? settings.locale === 'zh'
                    ? '已收录至导航页'
                    : 'Already in bookmarks'
                  : settings.locale === 'zh'
                    ? '一键收录至 Inbox'
                    : 'Save to Inbox'
              "
              @click.stop="collectHistoryEntry(entry)"
            >
              <Check v-if="isUrlCollected(entry.url)" class="h-3 w-3" />
              <BookmarkPlus v-else class="h-3 w-3" />
            </button>
          </div>
        </div>

        <div
          v-else-if="pagedFrequentItems.length > 0"
          :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
          :style="cardItemsGridStyle(!settings.showSiteUrl)"
        >
          <button
            v-for="item in pagedFrequentItems"
            :key="item.id"
            :data-ctx-site-id="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 font-normal hover:border-accent/40 hover:bg-accent/10"
            :class="settings.showSiteUrl ? 'w-full min-w-0 justify-start px-2.5 py-1.5' : 'px-2 py-1.5 tooltip tooltip-top'"
            :data-tip="!settings.showSiteUrl ? `${item.title} (${item.clicks})` : undefined"
            @click="openItem(item)"
          >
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
            <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
            <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ item.clicks }}</span>
          </button>
        </div>

          <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
        </div>
      </div>
    </div>

    <!-- 3. Recently Visited (Unmerged standalone card) -->
    <div
      v-if="settings.showRecent && !showMergedHistoryCard"
      data-diy-id="quick-recent"
      data-diy-group="quick-cards"
      :data-diy-label="settings.locale === 'zh' ? '最近访问卡片' : 'Recently Visited Card'"
      :data-diy-group-label="settings.locale === 'zh' ? '快捷访问卡片' : 'Quick Access Cards'"
      class="card group/qcard relative overflow-visible border border-base-content/10 shadow-sm hover:z-20"
      :class="[surfaceClass, openCardSettings === 'recent' ? 'z-30' : '', getDiyHoverClassFor('quick-recent', 'quick-cards')]"
      :style="getDiyStyleFor('quick-recent', 'quick-cards')"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex min-w-0 items-center">
          <h2 class="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            <Clock class="h-3.5 w-3.5 shrink-0 text-secondary" />
            <span class="truncate">{{ t.sections.recent }}</span>
            <template v-if="settings.showQuickCardBadges !== false">
              <span
                v-if="hasBrowserHistory"
                class="badge badge-secondary badge-soft badge-xs shrink-0 gap-1"
                :title="t.sections.fromHistory"
              >
                <History class="h-3 w-3" />
                {{ activeRecentCount }}
              </span>
              <span v-else class="badge badge-ghost badge-xs shrink-0">{{ activeRecentCount }}</span>
            </template>
          </h2>
        </div>

        <!-- Zero-footprint Floating Hover Action Pill (reveals only when hovering the top-right button zone) -->
        <div
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 text-xs font-medium tabular-nums shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            openCardSettings === 'recent'
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
            <div v-if="recentTotalPages > 1" class="flex items-center gap-0.5 text-xs font-medium tabular-nums">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="recentPage <= 1"
                @click="recentPage--"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
              <span class="inline-flex items-center px-0.5 opacity-90">
                <input
                  type="text"
                  inputmode="numeric"
                  :value="recentPage"
                  class="w-6 rounded-md bg-transparent px-0.5 text-center text-xs font-medium tabular-nums transition-colors hover:bg-base-content/10 focus:bg-base-100/80 focus:outline-none focus:ring-1 focus:ring-primary/50"
                  :aria-label="settings.locale === 'zh' ? '跳转页码' : 'Jump to page'"
                  @focus="($event.target as HTMLInputElement).select()"
                  @keydown.enter="commitPageInput('recent', $event); ($event.target as HTMLInputElement).blur()"
                  @blur="commitPageInput('recent', $event)"
                />
                <span class="opacity-65">/{{ recentTotalPages }}</span>
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="recentPage >= recentTotalPages"
                @click="recentPage++"
              >
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
            </div>

            <!-- Inline Quick Customize Popover -->
            <div class="relative">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :class="openCardSettings === 'recent' ? 'bg-primary/15 text-primary' : 'opacity-65 hover:opacity-100'"
                :title="settings.locale === 'zh' ? '自定义视图' : 'Customize view'"
                @click.stop="openCardSettings = openCardSettings === 'recent' ? null : 'recent'"
              >
                <SlidersHorizontal class="h-3.5 w-3.5" />
              </button>
              <div
                v-if="openCardSettings === 'recent'"
                class="fixed inset-0 z-20"
                @click="openCardSettings = null"
              />
              <div
                v-if="openCardSettings === 'recent'"
                class="absolute right-0 top-full z-30 mt-1.5 w-56 space-y-2 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
                @click.stop
              >
                <label v-if="settings.showFrequent" class="flex cursor-pointer items-center justify-between gap-2 border-b border-base-content/10 pb-2">
                  <span class="font-medium">
                    {{ settings.locale === 'zh' ? '合并最常/最近为单卡' : 'Merge Frequent & Recent' }}
                  </span>
                  <input
                    v-model="settings.mergeFrequentRecentCard"
                    type="checkbox"
                    class="toggle toggle-primary toggle-xs"
                  />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示网站名称' : 'Show site name' }}</span>
                  <input v-model="settings.showSiteUrl" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示数量徽章' : 'Show count badge' }}</span>
                  <input v-model="settings.showQuickCardBadges" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示已收录标记' : 'Show saved mark' }}</span>
                  <input v-model="settings.showCollectedBadge" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                  <div class="flex items-center gap-1">
                    <span class="opacity-75">{{ settings.locale === 'zh' ? '每行列数' : 'Per row' }}</span>
                    <button
                      v-if="manualCols > 0"
                      type="button"
                      class="badge badge-primary badge-soft badge-xs cursor-pointer"
                      @click="resetAutoCols"
                    >
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </button>
                    <span v-else class="badge badge-ghost badge-xs">
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(-1)">-</button>
                    <span class="w-6 text-center font-semibold">{{ manualCols > 0 ? manualCols : '-' }}</span>
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustCols(1)">+</button>
                  </div>
                </div>
                <div class="flex items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                  <div class="flex items-center gap-1">
                    <span class="opacity-75">{{ settings.locale === 'zh' ? '每页条数' : 'Per page' }}</span>
                    <button
                      v-if="isManualPageSize"
                      type="button"
                      class="badge badge-primary badge-soft badge-xs cursor-pointer"
                      @click="resetAutoPageSize"
                    >
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </button>
                    <span v-else class="badge badge-ghost badge-xs">
                      {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 tabular-nums">
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustPageSize(-1, recentPageSize)">-</button>
                    <span class="w-6 text-center font-semibold">{{ recentPageSize }}</span>
                    <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="adjustPageSize(1, recentPageSize)">+</button>
                  </div>
                </div>
              </div>
            </div>
        </div>

        <div ref="recentBodyRef">
          <div
            v-if="hasBrowserHistory && pagedHistoryRecent.length > 0"
            :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
            :style="cardItemsGridStyle(!settings.showSiteUrl)"
          >
          <div
            v-for="entry in pagedHistoryRecent"
            :key="entry.domain"
            class="group relative flex items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/60 min-h-8 transition-colors hover:border-secondary/40 hover:bg-secondary/10"
            :class="settings.showSiteUrl ? 'w-full min-w-0 px-2.5 py-1.5' : 'px-2 py-1.5 justify-center tooltip tooltip-top'"
            :data-tip="!settings.showSiteUrl ? entry.domain : undefined"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              :class="{ 'justify-center': !settings.showSiteUrl }"
              @click="openUrl(entry.url)"
            >
              <SiteIcon
                :icon="entry.icon"
                :url="entry.url"
                img-class="h-4 w-4 shrink-0 rounded object-contain"
                tone="solid"
              />
              <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
            </button>
            <button
              v-if="!isUrlCollected(entry.url) || settings.showCollectedBadge"
              type="button"
              class="btn btn-ghost btn-xs btn-circle shrink-0 transition-opacity"
              :class="[
                settings.showSiteUrl
                  ? 'h-5 w-5 min-h-0'
                  : 'absolute -top-1.5 -right-1.5 z-10 h-4 w-4 min-h-0 border border-base-content/15 bg-base-100/95 shadow-xs',
                isUrlCollected(entry.url)
                  ? 'text-success opacity-75'
                  : 'text-primary opacity-0 group-hover:opacity-100 focus:opacity-100',
              ]"
              :title="
                isUrlCollected(entry.url)
                  ? settings.locale === 'zh'
                    ? '已收录至导航页'
                    : 'Already in bookmarks'
                  : settings.locale === 'zh'
                    ? '一键收录至 Inbox'
                    : 'Save to Inbox'
              "
              @click.stop="collectHistoryEntry(entry)"
            >
              <Check v-if="isUrlCollected(entry.url)" class="h-3 w-3" />
              <BookmarkPlus v-else class="h-3 w-3" />
            </button>
          </div>
        </div>

        <div
          v-else-if="pagedRecentItems.length > 0"
          :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
          :style="cardItemsGridStyle(!settings.showSiteUrl)"
        >
          <button
            v-for="item in pagedRecentItems"
            :key="item.id"
            :data-ctx-site-id="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 font-normal hover:border-secondary/40 hover:bg-secondary/10"
            :class="settings.showSiteUrl ? 'w-full min-w-0 justify-start px-2.5 py-1.5' : 'px-2 py-1.5 tooltip tooltip-top'"
            :data-tip="!settings.showSiteUrl ? item.title : undefined"
            @click="openItem(item)"
          >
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
            <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
          </button>
        </div>

          <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.quick-stack-fade-enter-active,
.quick-stack-fade-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.quick-stack-fade-enter-from {
  opacity: 0;
  transform: translateY(4px);
}
.quick-stack-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
