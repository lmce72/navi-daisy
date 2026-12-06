<script setup lang="ts">
import { Clock, Flame, Globe, Pin } from 'lucide-vue-next'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavItem } from '../types/navigation'

const { settings, pinnedItems, recentItems, frequentItems, t, recordVisit } = useNavigationStore()

const hasAnySection = () =>
  (settings.value.showPinned && pinnedItems.value.length > 0) ||
  (settings.value.showRecent && recentItems.value.length > 0) ||
  (settings.value.showFrequent && frequentItems.value.length > 0)

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function open(item: NavItem) {
  recordVisit(item)
}
</script>

<template>
  <section v-if="hasAnySection()" class="grid grid-cols-1 gap-4 lg:grid-cols-3">
    <!-- Pinned -->
    <div
      v-if="settings.showPinned && pinnedItems.length > 0"
      class="card border border-base-content/10 shadow-sm"
      :class="settings.ambientScene !== 'none' ? 'glass-card' : 'bg-base-100'"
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
            @click="open(item)"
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

    <!-- Recently Visited -->
    <div
      v-if="settings.showRecent && recentItems.length > 0"
      class="card border border-base-content/10 shadow-sm"
      :class="settings.ambientScene !== 'none' ? 'glass-card' : 'bg-base-100'"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Clock class="h-3.5 w-3.5 text-secondary" />
            {{ t.sections.recent }}
          </h2>
          <span class="badge badge-ghost badge-xs">{{ recentItems.length }}</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="item in recentItems"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-secondary/40 hover:bg-secondary/10"
            @click="open(item)"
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

    <!-- Most Frequent -->
    <div
      v-if="settings.showFrequent && frequentItems.length > 0"
      class="card border border-base-content/10 shadow-sm"
      :class="settings.ambientScene !== 'none' ? 'glass-card' : 'bg-base-100'"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex items-center justify-between">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Flame class="h-3.5 w-3.5 text-accent" />
            {{ t.sections.frequent }}
          </h2>
          <span class="badge badge-ghost badge-xs">Top {{ frequentItems.length }}</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="item in frequentItems"
            :key="item.id"
            type="button"
            class="btn btn-xs h-auto min-h-8 gap-1.5 rounded-xl border border-base-content/10 bg-base-200/60 px-2.5 py-1.5 font-normal hover:border-accent/40 hover:bg-accent/10"
            :title="hostOf(item.url)"
            @click="open(item)"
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
