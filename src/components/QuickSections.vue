<script setup lang="ts">
import { ChevronLeft, ChevronRight, Clock, Flame, Globe, History, Pin, SlidersHorizontal } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavItem } from '../types/navigation'
import { parseIconSpec, resolveDisplayIconUrl } from '../utils/iconStyle'

function iconBgStyle(icon?: string): Record<string, string> | undefined {
  const bg = parseIconSpec(icon).bg
  return bg ? { backgroundColor: bg } : undefined
}

function siteIconSrc(icon?: string): string {
  return resolveDisplayIconUrl(icon, effectivePrimaryHex.value)
}

const {
  settings,
  surfaceClass,
  effectivePrimaryHex,
  pinnedItems,
  recentItems,
  frequentItems,
  hasBrowserHistory,
  historyRecentDomains,
  historyFrequentDomains,
  t,
  recordVisit,
} = useNavigationStore()

const frequentBodyRef = ref<HTMLElement | null>(null)
const recentBodyRef = ref<HTMLElement | null>(null)
const autoFrequentPageSize = ref(6)
const autoRecentPageSize = ref(6)

function computeThreeRowCapacity(el: HTMLElement | null, withVisits: boolean): number {
  if (!el || typeof window === 'undefined') return 6
  const width = el.clientWidth
  if (width <= 0) return 6

  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  if (settings.value.showSiteUrl) {
    // Matches .quick-items-grid: minmax(9.5rem, 1fr), gap 0.45rem
    const minCell = 9.5 * rootPx
    const gap = 0.45 * rootPx
    const cols = Math.max(1, Math.floor((width + gap) / (minCell + gap)))
    return cols * 3
  }

  // Icon-only or icon + visit count mode (flex-wrap, gap-1.5 = 0.375rem)
  const gap = 0.375 * rootPx
  const firstBtn = el.querySelector('button') as HTMLElement | null
  let itemWidth = firstBtn && firstBtn.offsetWidth > 0 ? firstBtn.offsetWidth : 0
  if (itemWidth <= 0) {
    itemWidth = withVisits ? 3.8 * rootPx : 2.15 * rootPx
  }
  const cols = Math.max(1, Math.floor((width + gap) / (itemWidth + gap)))
  return Math.max(3, cols * 3)
}

function recalcAutoCapacities() {
  autoFrequentPageSize.value = computeThreeRowCapacity(
    frequentBodyRef.value,
    Boolean(settings.value.showClickCounts),
  )
  autoRecentPageSize.value = computeThreeRowCapacity(recentBodyRef.value, false)
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  nextTick(recalcAutoCapacities)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      recalcAutoCapacities()
    })
    if (frequentBodyRef.value) resizeObserver.observe(frequentBodyRef.value)
    if (recentBodyRef.value) resizeObserver.observe(recentBodyRef.value)
  }
  window.addEventListener('resize', recalcAutoCapacities, { passive: true })
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', recalcAutoCapacities)
})

watch(
  () => [
    settings.value.showSiteUrl,
    settings.value.showClickCounts,
    settings.value.uiScale,
    settings.value.fontSize,
    settings.value.showPinned,
    settings.value.showFrequent,
    settings.value.showRecent,
  ],
  () => {
    nextTick(() => {
      if (resizeObserver) {
        resizeObserver.disconnect()
        if (frequentBodyRef.value) resizeObserver.observe(frequentBodyRef.value)
        if (recentBodyRef.value) resizeObserver.observe(recentBodyRef.value)
      }
      recalcAutoCapacities()
    })
  },
)

const isManualPageSize = computed(() => Number(settings.value.quickCardPageSize) > 0)
const pinnedPageSize = computed(() =>
  isManualPageSize.value ? Math.max(1, Number(settings.value.quickCardPageSize)) : 6,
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
const openCardSettings = ref<'frequent' | 'recent' | null>(null)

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

const gridColsClass = computed(() => {
  if (enabledCount.value === 1) return 'grid-cols-1'
  if (enabledCount.value === 2) return 'grid-cols-1 lg:grid-cols-2'
  return 'grid-cols-1 lg:grid-cols-3'
})

function openItem(item: NavItem) {
  recordVisit(item)
}

function openUrl(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <section v-if="enabledCount > 0" class="grid gap-4" :class="gridColsClass">
    <!-- 1. Pinned -->
    <div
      v-if="settings.showPinned"
      class="card border border-base-content/10 shadow-sm"
      :class="surfaceClass"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Pin class="h-3.5 w-3.5 text-primary" />
            {{ t.sections.pinned }}
            <span class="badge badge-ghost badge-xs">{{ pinnedItems.length }}</span>
          </h2>
          <div v-if="pinnedTotalPages > 1" class="flex items-center gap-1 text-sm font-medium tabular-nums">
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
              :disabled="pinnedPage <= 1"
              @click="pinnedPage--"
            >
              <ChevronLeft class="h-4 w-4" />
            </button>
            <span class="px-1 opacity-85">{{ pinnedPage }}/{{ pinnedTotalPages }}</span>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
              :disabled="pinnedPage >= pinnedTotalPages"
              @click="pinnedPage++"
            >
              <ChevronRight class="h-4 w-4" />
            </button>
          </div>
        </div>

        <div v-if="pagedPinned.length > 0" class="quick-items-grid">
          <button
            v-for="item in pagedPinned"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 w-full min-w-0 justify-start gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-primary/40 hover:bg-primary/10"
            @click="openItem(item)"
          >
            <span
              v-if="item.icon && iconBgStyle(item.icon)"
              class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full p-0.5"
              :style="iconBgStyle(item.icon)"
            >
              <img :src="siteIconSrc(item.icon)" alt="" class="h-3.5 w-3.5 rounded object-contain" loading="lazy" />
            </span>
            <img
              v-else-if="item.icon"
              :src="siteIconSrc(item.icon)"
              alt=""
              class="h-4 w-4 shrink-0 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
          </button>
        </div>
        <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
      </div>
    </div>

    <!-- 2. Most Frequent -->
    <div
      v-if="settings.showFrequent"
      class="card relative overflow-visible border border-base-content/10 shadow-sm"
      :class="surfaceClass"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Flame class="h-3.5 w-3.5 text-accent" />
            {{ t.sections.frequent }}
            <span
              v-if="hasBrowserHistory"
              class="badge badge-accent badge-soft badge-xs gap-1"
              :title="t.sections.fromHistory"
            >
              <History class="h-3 w-3" />
              {{ activeFrequentCount }}
            </span>
            <span v-else class="badge badge-ghost badge-xs">{{ activeFrequentCount }}</span>
          </h2>

          <div class="flex items-center gap-1">
            <div v-if="frequentTotalPages > 1" class="flex items-center gap-1 text-sm font-medium tabular-nums">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
                :disabled="frequentPage <= 1"
                @click="frequentPage--"
              >
                <ChevronLeft class="h-4 w-4" />
              </button>
              <span class="px-1 opacity-85">{{ frequentPage }}/{{ frequentTotalPages }}</span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
                :disabled="frequentPage >= frequentTotalPages"
                @click="frequentPage++"
              >
                <ChevronRight class="h-4 w-4" />
              </button>
            </div>

            <!-- Inline Quick Customize Popover -->
            <div class="relative">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
                :class="openCardSettings === 'frequent' ? 'bg-primary/15 text-primary' : 'opacity-65 hover:opacity-100'"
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
                class="absolute right-0 top-full z-30 mt-1.5 w-52 space-y-2 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
              >
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示访问次数' : 'Show visits' }}</span>
                  <input v-model="settings.showClickCounts" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示网站名称' : 'Show site name' }}</span>
                  <input v-model="settings.showSiteUrl" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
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
        </div>

        <div ref="frequentBodyRef">
          <div
            v-if="hasBrowserHistory && pagedHistoryFrequent.length > 0"
            :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
          >
          <button
            v-for="entry in pagedHistoryFrequent"
            :key="entry.domain"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 font-normal hover:border-accent/40 hover:bg-accent/10"
            :class="settings.showSiteUrl ? 'w-full min-w-0 justify-start px-2.5 py-1.5' : 'px-2 py-1.5 tooltip tooltip-top'"
            :data-tip="!settings.showSiteUrl ? `${entry.domain} (${entry.visits})` : undefined"
            @click="openUrl(entry.url)"
          >
            <img
              v-if="entry.icon"
              :src="entry.icon"
              alt=""
              class="h-4 w-4 shrink-0 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
            <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ entry.visits }}</span>
          </button>
        </div>

        <div
          v-else-if="pagedFrequentItems.length > 0"
          :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
        >
          <button
            v-for="item in pagedFrequentItems"
            :key="item.id"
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
              <img :src="siteIconSrc(item.icon)" alt="" class="h-3.5 w-3.5 rounded object-contain" loading="lazy" />
            </span>
            <img
              v-else-if="item.icon"
              :src="siteIconSrc(item.icon)"
              alt=""
              class="h-4 w-4 shrink-0 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
            <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ item.clicks }}</span>
          </button>
        </div>

          <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
        </div>
      </div>
    </div>

    <!-- 3. Recently Visited -->
    <div
      v-if="settings.showRecent"
      class="card relative overflow-visible border border-base-content/10 shadow-sm"
      :class="surfaceClass"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Clock class="h-3.5 w-3.5 text-secondary" />
            {{ t.sections.recent }}
            <span
              v-if="hasBrowserHistory"
              class="badge badge-secondary badge-soft badge-xs gap-1"
              :title="t.sections.fromHistory"
            >
              <History class="h-3 w-3" />
              {{ activeRecentCount }}
            </span>
            <span v-else class="badge badge-ghost badge-xs">{{ activeRecentCount }}</span>
          </h2>

          <div class="flex items-center gap-1">
            <div v-if="recentTotalPages > 1" class="flex items-center gap-1 text-sm font-medium tabular-nums">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
                :disabled="recentPage <= 1"
                @click="recentPage--"
              >
                <ChevronLeft class="h-4 w-4" />
              </button>
              <span class="px-1 opacity-85">{{ recentPage }}/{{ recentTotalPages }}</span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
                :disabled="recentPage >= recentTotalPages"
                @click="recentPage++"
              >
                <ChevronRight class="h-4 w-4" />
              </button>
            </div>

            <!-- Inline Quick Customize Popover -->
            <div class="relative">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-7 w-7 min-h-0"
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
                class="absolute right-0 top-full z-30 mt-1.5 w-52 space-y-2 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
              >
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span>{{ settings.locale === 'zh' ? '显示网站名称' : 'Show site name' }}</span>
                  <input v-model="settings.showSiteUrl" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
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
        </div>

        <div ref="recentBodyRef">
          <div
            v-if="hasBrowserHistory && pagedHistoryRecent.length > 0"
            :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
          >
          <button
            v-for="entry in pagedHistoryRecent"
            :key="entry.domain"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 font-normal hover:border-secondary/40 hover:bg-secondary/10"
            :class="settings.showSiteUrl ? 'w-full min-w-0 justify-start px-2.5 py-1.5' : 'px-2 py-1.5 tooltip tooltip-top'"
            :data-tip="!settings.showSiteUrl ? entry.domain : undefined"
            @click="openUrl(entry.url)"
          >
            <img
              v-if="entry.icon"
              :src="entry.icon"
              alt=""
              class="h-4 w-4 shrink-0 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
          </button>
        </div>

        <div
          v-else-if="pagedRecentItems.length > 0"
          :class="settings.showSiteUrl ? 'quick-items-grid' : 'flex flex-wrap gap-1.5'"
        >
          <button
            v-for="item in pagedRecentItems"
            :key="item.id"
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
              <img :src="siteIconSrc(item.icon)" alt="" class="h-3.5 w-3.5 rounded object-contain" loading="lazy" />
            </span>
            <img
              v-else-if="item.icon"
              :src="siteIconSrc(item.icon)"
              alt=""
              class="h-4 w-4 shrink-0 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span v-if="settings.showSiteUrl" class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
          </button>
        </div>

          <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
        </div>
      </div>
    </div>
  </section>
</template>
