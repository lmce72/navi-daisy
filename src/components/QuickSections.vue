<script setup lang="ts">
import { Clock, Flame, Globe, History, Pin } from 'lucide-vue-next'
import { computed } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavItem } from '../types/navigation'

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

const showRecentCard = computed(
  () =>
    settings.value.showRecent &&
    (hasBrowserHistory.value ? historyRecentDomains.value.length > 0 : recentItems.value.length > 0),
)

const showFrequentCard = computed(
  () =>
    settings.value.showFrequent &&
    (hasBrowserHistory.value
      ? historyFrequentDomains.value.length > 0
      : frequentItems.value.length > 0),
)

const hasAnySection = computed(
  () =>
    (settings.value.showPinned && pinnedItems.value.length > 0) ||
    showRecentCard.value ||
    showFrequentCard.value,
)

function openItem(item: NavItem) {
  recordVisit(item)
}

function openUrl(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <section v-if="hasAnySection" class="grid grid-cols-1 gap-4 lg:grid-cols-3">
    <!-- Pinned -->
    <div
      v-if="settings.showPinned && pinnedItems.length > 0"
      class="card border border-base-content/10 shadow-sm"
      :class="surfaceClass"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Pin class="h-3.5 w-3.5 text-primary" />
            {{ t.sections.pinned }}
          </h2>
          <span class="badge badge-ghost badge-xs">{{ pinnedItems.length }}</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="item in pinnedItems"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-primary/40 hover:bg-primary/10"
            @click="openItem(item)"
          >
            <img
              v-if="item.icon"
              :src="item.icon"
              alt=""
              class="h-4 w-4 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 opacity-60" />
            <span class="max-w-28 truncate text-xs font-medium">{{ item.title }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Recently Visited (Browser History Domains in Extension mode, or in-app history) -->
    <div
      v-if="showRecentCard"
      class="card border border-base-content/10 shadow-sm"
      :class="surfaceClass"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Clock class="h-3.5 w-3.5 text-secondary" />
            {{ t.sections.recent }}
          </h2>
          <span
            v-if="hasBrowserHistory"
            class="badge badge-secondary badge-soft badge-xs gap-1"
            :title="t.sections.fromHistory"
          >
            <History class="h-3 w-3" />
            History
          </span>
          <span v-else class="badge badge-ghost badge-xs">{{ recentItems.length }}</span>
        </div>

        <div v-if="hasBrowserHistory" class="flex flex-wrap gap-1.5">
          <button
            v-for="entry in historyRecentDomains"
            :key="entry.domain"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-secondary/40 hover:bg-secondary/10"
            @click="openUrl(entry.url)"
          >
            <img
              v-if="entry.icon"
              :src="entry.icon"
              alt=""
              class="h-4 w-4 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 opacity-60" />
            <span class="max-w-32 truncate text-xs font-medium">{{ entry.domain }}</span>
          </button>
        </div>

        <div v-else class="flex flex-wrap gap-1.5">
          <button
            v-for="item in recentItems"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-secondary/40 hover:bg-secondary/10"
            @click="openItem(item)"
          >
            <img
              v-if="item.icon"
              :src="item.icon"
              alt=""
              class="h-4 w-4 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 opacity-60" />
            <span class="max-w-28 truncate text-xs font-medium">{{ item.title }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Most Frequent (Browser History Domains in Extension mode, or in-app clicks) -->
    <div
      v-if="showFrequentCard"
      class="card border border-base-content/10 shadow-sm"
      :class="surfaceClass"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Flame class="h-3.5 w-3.5 text-accent" />
            {{ t.sections.frequent }}
          </h2>
          <span
            v-if="hasBrowserHistory"
            class="badge badge-accent badge-soft badge-xs gap-1"
            :title="t.sections.fromHistory"
          >
            <History class="h-3 w-3" />
            History
          </span>
          <span v-else class="badge badge-ghost badge-xs">Top {{ frequentItems.length }}</span>
        </div>

        <div v-if="hasBrowserHistory" class="flex flex-wrap gap-1.5">
          <button
            v-for="entry in historyFrequentDomains"
            :key="entry.domain"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-accent/40 hover:bg-accent/10"
            @click="openUrl(entry.url)"
          >
            <img
              v-if="entry.icon"
              :src="entry.icon"
              alt=""
              class="h-4 w-4 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 opacity-60" />
            <span class="max-w-28 truncate text-xs font-medium">{{ entry.domain }}</span>
            <span class="badge badge-accent badge-soft badge-xs">{{ entry.visits }}</span>
          </button>
        </div>

        <div v-else class="flex flex-wrap gap-1.5">
          <button
            v-for="item in frequentItems"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-accent/40 hover:bg-accent/10"
            @click="openItem(item)"
          >
            <img
              v-if="item.icon"
              :src="item.icon"
              alt=""
              class="h-4 w-4 rounded object-contain"
              loading="lazy"
            />
            <Globe v-else class="h-3.5 w-3.5 opacity-60" />
            <span class="max-w-24 truncate text-xs font-medium">{{ item.title }}</span>
            <span class="badge badge-accent badge-soft badge-xs">{{ item.clicks }}</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
