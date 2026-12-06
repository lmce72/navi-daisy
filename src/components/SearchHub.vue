<script setup lang="ts">
import { ArrowUpRight, Bot, ExternalLink, Globe, Search, Sparkles, X } from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { AI_JUMP_ENGINES } from '../data/defaults'
import type { SearchEngine } from '../types/navigation'

const props = defineProps<{
  compact?: boolean
}>()

const {
  searchQuery,
  searchOpen,
  enabledSearchEngines,
  matchingItems,
  settings,
  surfaceClass,
  t,
  recordVisit,
} = useNavigationStore()

const inputRef = ref<HTMLInputElement | null>(null)
const activeEngineIndex = ref(0)
const selectedResultIndex = ref(-1)
const isFocused = ref(false)

const activeEngine = computed<SearchEngine | undefined>(
  () => enabledSearchEngines.value[activeEngineIndex.value] ?? enabledSearchEngines.value[0],
)

function buildSearchUrl(engine: SearchEngine, query: string): string {
  const q = encodeURIComponent(query.trim())
  if (!q) return engine.urlTemplate.replace(/\?.*$/, '')
  return engine.urlTemplate.replace('{q}', q)
}

function runSearch(engine?: SearchEngine) {
  const target = engine ?? activeEngine.value
  if (!target) return
  const q = searchQuery.value.trim()
  if (!q && !target.isAI) return
  window.open(buildSearchUrl(target, q), '_blank', 'noopener,noreferrer')
}

function runAllEngines() {
  const q = searchQuery.value.trim()
  if (!q) return
  for (const engine of enabledSearchEngines.value) {
    window.open(buildSearchUrl(engine, q), '_blank', 'noopener,noreferrer')
  }
}

function closeSearch() {
  searchQuery.value = ''
  selectedResultIndex.value = -1
  if (props.compact) {
    searchOpen.value = false
  } else {
    inputRef.value?.blur()
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Tab' && enabledSearchEngines.value.length > 1) {
    e.preventDefault()
    activeEngineIndex.value = (activeEngineIndex.value + 1) % enabledSearchEngines.value.length
    return
  }

  if (e.key === 'ArrowDown' && matchingItems.value.length > 0) {
    e.preventDefault()
    selectedResultIndex.value =
      (selectedResultIndex.value + 1) % Math.min(matchingItems.value.length, 6)
    return
  }

  if (e.key === 'ArrowUp' && matchingItems.value.length > 0) {
    e.preventDefault()
    const max = Math.min(matchingItems.value.length, 6)
    selectedResultIndex.value = (selectedResultIndex.value - 1 + max) % max
    return
  }

  if (e.key === 'Escape') {
    closeSearch()
    return
  }

  if (e.key === 'Enter') {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      runAllEngines()
      return
    }
    if (selectedResultIndex.value >= 0 && matchingItems.value[selectedResultIndex.value]) {
      e.preventDefault()
      recordVisit(matchingItems.value[selectedResultIndex.value]!)
      return
    }
    e.preventDefault()
    runSearch()
  }
}

onMounted(() => {
  if (props.compact) {
    void nextTick(() => inputRef.value?.focus())
  }
})
</script>

<template>
  <!-- ================================================================ -->
  <!-- COMPACT MODE: Centered inside TopNavbar                          -->
  <!-- ================================================================ -->
  <div v-if="compact" class="relative w-full max-w-xl">
    <div
      class="join w-full rounded-xl border border-base-content/15 shadow-md transition-all"
      :class="[surfaceClass, isFocused ? 'ring-2 ring-primary/35 border-primary/60' : '']"
    >
      <div class="flex flex-1 items-center pl-3">
        <Search class="h-4 w-4 shrink-0 opacity-60" />
        <input
          ref="inputRef"
          v-model="searchQuery"
          type="text"
          class="input input-ghost input-sm w-full border-0 bg-transparent text-sm focus:outline-none focus:bg-transparent"
          :placeholder="t.searchPlaceholder"
          @focus="isFocused = true"
          @blur="isFocused = false"
          @keydown="handleKeydown"
        />
        <span
          v-if="activeEngine"
          class="badge badge-primary badge-xs mr-1.5 hidden sm:inline-flex shrink-0"
        >
          {{ activeEngine.name }}
        </span>
        <button
          type="button"
          class="btn btn-ghost btn-xs btn-circle mr-1"
          @click="closeSearch"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      </div>
      <button
        type="button"
        class="btn btn-primary btn-sm join-item rounded-r-xl px-3"
        @click="runSearch()"
      >
        <ArrowUpRight class="h-4 w-4" />
      </button>
    </div>

    <!-- Floating Search Popover: Engine selector + Local Matches + Multi-Engine + AI -->
    <div
      v-if="isFocused || searchQuery.trim()"
      class="absolute left-0 right-0 z-50 mt-2 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 shadow-2xl backdrop-blur-xl space-y-2.5"
    >
      <!-- Engine Switcher Pills -->
      <div class="flex flex-wrap items-center gap-1">
        <button
          v-for="(engine, idx) in enabledSearchEngines"
          :key="engine.id"
          type="button"
          class="btn btn-xs rounded-full"
          :class="activeEngineIndex === idx ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
          @mousedown.prevent="activeEngineIndex = idx; inputRef?.focus()"
        >
          {{ engine.name }}
        </button>
        <button
          v-if="searchQuery.trim()"
          type="button"
          class="btn btn-xs btn-soft btn-secondary rounded-full ml-auto gap-1"
          @mousedown.prevent="runAllEngines"
        >
          <ExternalLink class="h-3 w-3" />
          {{ t.multiSearch.openAll }}
        </button>
      </div>

      <!-- Local Bookmark Matches -->
      <template v-if="searchQuery.trim()">
        <div class="text-[11px] font-semibold opacity-60 px-1">
          {{ t.localMatches }} ({{ matchingItems.length }})
        </div>
        <ul v-if="matchingItems.length > 0" class="menu menu-sm p-0 max-h-56 overflow-y-auto">
          <li v-for="(item, idx) in matchingItems.slice(0, 6)" :key="item.id">
            <button
              type="button"
              class="flex items-center justify-between rounded-xl py-1.5"
              :class="{ 'bg-primary/15 text-primary': selectedResultIndex === idx }"
              @mousedown.prevent="recordVisit(item)"
            >
              <div class="flex min-w-0 items-center gap-2">
                <img
                  v-if="item.icon"
                  :src="item.icon"
                  alt=""
                  class="h-4 w-4 shrink-0 rounded object-contain"
                />
                <Globe v-else class="h-4 w-4 shrink-0 opacity-60" />
                <span class="truncate text-sm font-medium">{{ item.title }}</span>
              </div>
              <ExternalLink class="h-3.5 w-3.5 shrink-0 opacity-50" />
            </button>
          </li>
        </ul>
        <div v-else class="px-2 py-1 text-xs opacity-65">
          {{ t.noLocalMatches }}
        </div>
      </template>

      <!-- AI Quick Jump -->
      <div
        v-if="settings.showAIBar"
        class="flex flex-wrap items-center gap-1 border-t border-base-content/10 pt-2"
      >
        <span class="mr-1 inline-flex items-center gap-1 text-[11px] opacity-65">
          <Sparkles class="h-3 w-3 text-primary" />
          {{ t.directAI }}:
        </span>
        <button
          v-for="ai in AI_JUMP_ENGINES"
          :key="ai.id"
          type="button"
          class="btn btn-xs btn-ghost bg-base-200/70 rounded-full gap-1 hover:btn-primary"
          @mousedown.prevent="runSearch(ai)"
        >
          <Bot class="h-3 w-3" />
          {{ ai.name }}
        </button>
      </div>
    </div>
  </div>

  <!-- ================================================================ -->
  <!-- FULL MODE: Pure Search Homepage                                  -->
  <!-- ================================================================ -->
  <section v-else class="mx-auto my-auto w-full max-w-3xl py-14 sm:py-24 transition-all">
    <div class="mb-8 text-center">
      <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">{{ t.appName }}</h1>
      <p class="mt-2 text-sm opacity-70">{{ t.appSubtitle }}</p>
    </div>

    <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1">
        <button
          v-for="(engine, idx) in enabledSearchEngines"
          :key="engine.id"
          type="button"
          class="btn btn-xs rounded-full transition-all"
          :class="
            activeEngineIndex === idx
              ? 'btn-primary shadow-sm'
              : 'btn-ghost bg-base-200/60 hover:bg-base-200'
          "
          @click="activeEngineIndex = idx; inputRef?.focus()"
        >
          <Globe class="h-3 w-3 opacity-75" />
          <span>{{ engine.name }}</span>
        </button>
      </div>

      <div class="hidden sm:flex items-center gap-1 text-[11px] opacity-60">
        <kbd class="kbd kbd-xs">Tab</kbd>
        <span>Switch</span>
        <kbd class="kbd kbd-xs ml-1">Ctrl+Enter</kbd>
        <span>{{ t.searchAllEngines }}</span>
      </div>
    </div>

    <div class="relative">
      <div
        class="join w-full rounded-2xl border border-base-content/15 shadow-lg transition-all"
        :class="[surfaceClass, isFocused ? 'ring-2 ring-primary/35 border-primary/60' : '']"
      >
        <div class="flex flex-1 items-center pl-4">
          <Search class="h-4 w-4 shrink-0 opacity-55" />
          <input
            ref="inputRef"
            v-model="searchQuery"
            type="text"
            class="input input-ghost w-full border-0 bg-transparent text-sm sm:text-base focus:outline-none focus:bg-transparent"
            :placeholder="t.searchPlaceholder"
            @focus="isFocused = true"
            @blur="isFocused = false"
            @keydown="handleKeydown"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="btn btn-ghost btn-xs btn-circle mr-1"
            @click="searchQuery = ''; selectedResultIndex = -1; inputRef?.focus()"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          class="btn btn-primary join-item rounded-r-2xl px-4 sm:px-6"
          @click="runSearch()"
        >
          <span class="hidden sm:inline">{{ t.searchAction }}</span>
          <ArrowUpRight class="h-4 w-4 sm:hidden" />
        </button>
      </div>
    </div>

    <div v-if="settings.showAIBar" class="mt-3 flex flex-wrap items-center justify-center gap-1.5">
      <span class="mr-1 inline-flex items-center gap-1 text-xs font-medium opacity-65">
        <Sparkles class="h-3.5 w-3.5 text-primary" />
        {{ t.directAI }}:
      </span>
      <button
        v-for="ai in AI_JUMP_ENGINES"
        :key="ai.id"
        type="button"
        class="btn btn-xs btn-outline border-base-content/15 rounded-full gap-1 hover:btn-primary"
        @click="runSearch(ai)"
      >
        <Bot class="h-3 w-3" />
        {{ ai.name }}
      </button>
    </div>

    <div
      v-if="searchQuery.trim()"
      class="mt-4 rounded-2xl border border-base-content/10 p-3 shadow-sm"
      :class="surfaceClass"
    >
      <div class="mb-2 flex items-center justify-between gap-2">
        <span class="text-xs font-semibold opacity-70">
          {{ t.multiSearch.title }} ({{ enabledSearchEngines.length }})
        </span>
        <button type="button" class="btn btn-xs btn-primary btn-soft gap-1" @click="runAllEngines">
          <ExternalLink class="h-3 w-3" />
          {{ t.multiSearch.openAll }}
        </button>
      </div>
      <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
        <button
          v-for="engine in enabledSearchEngines"
          :key="engine.id"
          type="button"
          class="flex flex-col items-start rounded-xl border border-base-content/10 bg-base-200/55 p-2.5 text-left transition-all hover:border-primary/45 hover:bg-primary/10"
          @click="runSearch(engine)"
        >
          <div class="flex w-full items-center justify-between gap-1">
            <span class="text-xs font-semibold truncate">{{ engine.name }}</span>
            <ArrowUpRight class="h-3.5 w-3.5 shrink-0 opacity-60" />
          </div>
          <span class="mt-1 w-full truncate text-[11px] opacity-65">
            “{{ searchQuery.trim() }}”
          </span>
        </button>
      </div>
    </div>

    <div class="mt-8 text-center">
      <button
        type="button"
        class="btn btn-ghost btn-sm rounded-full opacity-75 hover:opacity-100"
        @click="settings.pureSearchMode = false"
      >
        {{ t.exitPureSearch }}
      </button>
    </div>
  </section>
</template>
