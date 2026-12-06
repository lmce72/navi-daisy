<script setup lang="ts">
import { ChevronLeft, ChevronRight, Clock, Flame, Globe, History, Pin } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavItem } from '../types/navigation'
import { parseIconSpec } from '../utils/iconStyle'

function iconBgStyle(icon?: string): Record<string, string> | undefined {
  const bg = parseIconSpec(icon).bg
  return bg ? { backgroundColor: bg } : undefined
}

const {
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
} = useNavigationStore()

const pageSize = computed(() => Math.max(Number(settings.value.quickCardPageSize) || 6, 1))

const pinnedPage = ref(1)
const frequentPage = ref(1)
const recentPage = ref(1)

const pinnedTotalPages = computed(() => Math.max(1, Math.ceil(pinnedItems.value.length / pageSize.value)))
const pagedPinned = computed(() => {
  const start = (pinnedPage.value - 1) * pageSize.value
  return pinnedItems.value.slice(start, start + pageSize.value)
})

const activeFrequentCount = computed(() =>
  hasBrowserHistory.value ? historyFrequentDomains.value.length : frequentItems.value.length,
)
const frequentTotalPages = computed(() =>
  Math.max(1, Math.ceil(activeFrequentCount.value / pageSize.value)),
)
const pagedHistoryFrequent = computed(() => {
  const start = (frequentPage.value - 1) * pageSize.value
  return historyFrequentDomains.value.slice(start, start + pageSize.value)
})
const pagedFrequentItems = computed(() => {
  const start = (frequentPage.value - 1) * pageSize.value
  return frequentItems.value.slice(start, start + pageSize.value)
})

const activeRecentCount = computed(() =>
  hasBrowserHistory.value ? historyRecentDomains.value.length : recentItems.value.length,
)
const recentTotalPages = computed(() =>
  Math.max(1, Math.ceil(activeRecentCount.value / pageSize.value)),
)
const pagedHistoryRecent = computed(() => {
  const start = (recentPage.value - 1) * pageSize.value
  return historyRecentDomains.value.slice(start, start + pageSize.value)
})
const pagedRecentItems = computed(() => {
  const start = (recentPage.value - 1) * pageSize.value
  return recentItems.value.slice(start, start + pageSize.value)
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
              <img :src="item.icon" alt="" class="h-3.5 w-3.5 rounded object-contain" loading="lazy" />
            </span>
            <img
              v-else-if="item.icon"
              :src="item.icon"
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
      class="card border border-base-content/10 shadow-sm"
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
        </div>

        <div v-if="hasBrowserHistory && pagedHistoryFrequent.length > 0" class="quick-items-grid">
          <button
            v-for="entry in pagedHistoryFrequent"
            :key="entry.domain"
            type="button"
            class="btn btn-xs h-auto min-h-8 w-full min-w-0 justify-start gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-accent/40 hover:bg-accent/10"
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
            <span class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
            <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ entry.visits }}</span>
          </button>
        </div>

        <div v-else-if="pagedFrequentItems.length > 0" class="quick-items-grid">
          <button
            v-for="item in pagedFrequentItems"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 w-full min-w-0 justify-start gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-accent/40 hover:bg-accent/10"
            @click="openItem(item)"
          >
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
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
            <span v-if="settings.showClickCounts" class="badge badge-accent badge-soft badge-xs shrink-0">{{ item.clicks }}</span>
          </button>
        </div>

        <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
      </div>
    </div>

    <!-- 3. Recently Visited -->
    <div
      v-if="settings.showRecent"
      class="card border border-base-content/10 shadow-sm"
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
        </div>

        <div v-if="hasBrowserHistory && pagedHistoryRecent.length > 0" class="quick-items-grid">
          <button
            v-for="entry in pagedHistoryRecent"
            :key="entry.domain"
            type="button"
            class="btn btn-xs h-auto min-h-8 w-full min-w-0 justify-start gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-secondary/40 hover:bg-secondary/10"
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
            <span class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ entry.domain }}</span>
          </button>
        </div>

        <div v-else-if="pagedRecentItems.length > 0" class="quick-items-grid">
          <button
            v-for="item in pagedRecentItems"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 w-full min-w-0 justify-start gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-secondary/40 hover:bg-secondary/10"
            @click="openItem(item)"
          >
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
            <Globe v-else class="h-3.5 w-3.5 shrink-0 opacity-60" />
            <span class="min-w-0 flex-1 truncate text-left text-xs font-medium">{{ item.title }}</span>
          </button>
        </div>

        <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
      </div>
    </div>
  </section>
</template>
