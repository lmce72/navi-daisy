<script setup lang="ts">
import {
  ArrowUpLeft,
  ArrowUpRight,
  Bookmark,
  Bot,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { AI_JUMP_ENGINES } from '../data/defaults'
import type { NavItem, SearchEngine } from '../types/navigation'
import { parseIconSpec, resolveDisplayIconUrl } from '../utils/iconStyle'

function iconBgStyle(icon?: string): Record<string, string> | undefined {
  const bg = parseIconSpec(icon).bg
  return bg ? { backgroundColor: bg } : undefined
}

const props = defineProps<{
  compact?: boolean
}>()

const {
  categories,
  effectivePrimaryHex,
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
const activeTab = ref<'local' | 'web' | 'ai'>('local')
const activeEngineIndex = ref(0)
const selectedResultIndex = ref(0)
const selectedSuggestIndex = ref(-1)
const currentPage = ref(1)
const PAGE_SIZE = 7
const suggestions = ref<string[]>([])
const suggestLoading = ref(false)
let suggestTimer: number | null = null
let suggestAbort: AbortController | null = null

const activeEngine = computed<SearchEngine | undefined>(
  () => enabledSearchEngines.value[activeEngineIndex.value] ?? enabledSearchEngines.value[0],
)

function resolveSuggestEndpoint(): string {
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return '/api/suggest'
  }
  return 'https://navi-daisy.rss-cf-proxy.workers.dev/api/suggest'
}

async function fetchSuggestions() {
  const q = searchQuery.value.trim()
  if (!q) {
    suggestions.value = []
    suggestLoading.value = false
    selectedSuggestIndex.value = -1
    return
  }
  if (suggestAbort) suggestAbort.abort()
  suggestAbort = new AbortController()
  suggestLoading.value = true
  try {
    const eng = activeEngine.value?.id || activeEngine.value?.name || 'google'
    const url = `${resolveSuggestEndpoint()}?q=${encodeURIComponent(q)}&engine=${encodeURIComponent(eng)}`
    const res = await fetch(url, { signal: suggestAbort.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { suggestions?: string[] }
    suggestions.value = Array.isArray(data.suggestions) ? data.suggestions : []
    selectedSuggestIndex.value = -1
  } catch (err) {
    if ((err as { name?: string })?.name !== 'AbortError') {
      suggestions.value = []
    }
  } finally {
    suggestLoading.value = false
  }
}

function scheduleFetchSuggestions() {
  if (suggestTimer !== null) window.clearTimeout(suggestTimer)
  if (!searchQuery.value.trim()) {
    suggestions.value = []
    suggestLoading.value = false
    selectedSuggestIndex.value = -1
    return
  }
  suggestTimer = window.setTimeout(() => {
    void fetchSuggestions()
  }, 180)
}

const categoryNameMap = computed(() => {
  const m = new Map<string, string>()
  for (const c of categories.value) m.set(c.id, c.name)
  return m
})

const totalPages = computed(() =>
  Math.max(1, Math.ceil(matchingItems.value.length / PAGE_SIZE)),
)

const pagedLocalMatches = computed<NavItem[]>(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return matchingItems.value.slice(start, start + PAGE_SIZE)
})

watch(searchQuery, () => {
  currentPage.value = 1
  selectedResultIndex.value = 0
  selectedSuggestIndex.value = -1
  if (matchingItems.value.length === 0 && searchQuery.value.trim()) {
    activeTab.value = 'web'
  }
  if (activeTab.value === 'web') {
    scheduleFetchSuggestions()
  }
})

watch([activeTab, activeEngineIndex], () => {
  selectedSuggestIndex.value = -1
  if (activeTab.value === 'web') {
    scheduleFetchSuggestions()
  }
})

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function buildSearchUrl(engine: SearchEngine, query: string): string {
  const q = encodeURIComponent(query.trim())
  if (!q) return engine.urlTemplate.replace(/\?.*$/, '')
  return engine.urlTemplate.replace('{q}', q)
}

function runSearch(engine?: SearchEngine, overrideQuery?: string) {
  const target = engine ?? activeEngine.value
  if (!target) return
  const q = (overrideQuery ?? searchQuery.value).trim()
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
  selectedResultIndex.value = 0
  currentPage.value = 1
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

  if (e.key === 'ArrowDown') {
    if (activeTab.value === 'local' && pagedLocalMatches.value.length > 0) {
      e.preventDefault()
      selectedResultIndex.value = (selectedResultIndex.value + 1) % pagedLocalMatches.value.length
      return
    }
    if (activeTab.value === 'web' && suggestions.value.length > 0) {
      e.preventDefault()
      selectedSuggestIndex.value = (selectedSuggestIndex.value + 1) % suggestions.value.length
      return
    }
  }

  if (e.key === 'ArrowUp') {
    if (activeTab.value === 'local' && pagedLocalMatches.value.length > 0) {
      e.preventDefault()
      const len = pagedLocalMatches.value.length
      selectedResultIndex.value = (selectedResultIndex.value - 1 + len) % len
      return
    }
    if (activeTab.value === 'web' && suggestions.value.length > 0) {
      e.preventDefault()
      const len = suggestions.value.length
      selectedSuggestIndex.value =
        selectedSuggestIndex.value <= 0 ? len - 1 : selectedSuggestIndex.value - 1
      return
    }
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
    if (
      activeTab.value === 'local' &&
      pagedLocalMatches.value[selectedResultIndex.value]
    ) {
      e.preventDefault()
      recordVisit(pagedLocalMatches.value[selectedResultIndex.value]!)
      return
    }
    if (
      activeTab.value === 'web' &&
      selectedSuggestIndex.value >= 0 &&
      suggestions.value[selectedSuggestIndex.value]
    ) {
      e.preventDefault()
      runSearch(activeEngine.value, suggestions.value[selectedSuggestIndex.value])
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
  <!-- COMPACT MODE: Radar-Search style Unified Floating Panel          -->
  <!-- ================================================================ -->
  <div v-if="compact" class="relative w-full max-w-2xl">
    <!-- Click-outside backdrop -->
    <div class="fixed inset-0 z-40" @click="closeSearch" />

    <div
      class="relative z-50 overflow-hidden rounded-2xl border border-base-content/15 bg-base-100/95 shadow-2xl backdrop-blur-xl"
    >
      <!-- Integrated Search Input Row -->
      <div class="flex items-center gap-2 border-b border-base-content/10 px-3 py-2">
        <Search class="h-4 w-4 shrink-0 text-primary" />
        <input
          ref="inputRef"
          v-model="searchQuery"
          type="text"
          class="w-full bg-transparent text-sm focus:outline-none"
          :placeholder="t.searchPlaceholder"
          @keydown="handleKeydown"
        />
        <span
          v-if="activeEngine"
          class="badge badge-primary badge-soft badge-xs hidden sm:inline-flex shrink-0"
        >
          {{ activeEngine.name }}
        </span>
        <button
          v-if="searchQuery"
          type="button"
          class="btn btn-ghost btn-xs btn-circle"
          @click="searchQuery = ''; inputRef?.focus()"
        >
          <X class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          class="btn btn-primary btn-xs gap-1 px-2.5"
          @click="runSearch()"
        >
          <ArrowUpRight class="h-3.5 w-3.5" />
        </button>
      </div>

      <!-- Radar-Search Underline Result Tabs -->
      <div class="flex items-center justify-between gap-2 border-b border-base-content/10 px-3">
        <div class="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            class="flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'local'
                ? 'border-primary text-primary'
                : 'border-transparent opacity-65 hover:opacity-100'
            "
            @click="activeTab = 'local'"
          >
            <Bookmark class="h-3.5 w-3.5" />
            <span>{{ t.localMatches }}</span>
            <span class="badge badge-ghost badge-xs tabular-nums">{{ matchingItems.length }}</span>
          </button>

          <button
            type="button"
            class="flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'web'
                ? 'border-primary text-primary'
                : 'border-transparent opacity-65 hover:opacity-100'
            "
            @click="activeTab = 'web'"
          >
            <Globe class="h-3.5 w-3.5" />
            <span>{{ t.searchAction }}</span>
            <span class="badge badge-ghost badge-xs tabular-nums">{{ enabledSearchEngines.length }}</span>
          </button>

          <button
            v-if="settings.showAIBar"
            type="button"
            class="flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === 'ai'
                ? 'border-primary text-primary'
                : 'border-transparent opacity-65 hover:opacity-100'
            "
            @click="activeTab = 'ai'"
          >
            <Sparkles class="h-3.5 w-3.5" />
            <span>{{ t.directAI }}</span>
            <span class="badge badge-ghost badge-xs tabular-nums">{{ AI_JUMP_ENGINES.length }}</span>
          </button>
        </div>

        <button
          v-if="searchQuery.trim()"
          type="button"
          class="btn btn-ghost btn-xs text-primary gap-1 shrink-0"
          @click="runAllEngines"
        >
          <ExternalLink class="h-3 w-3" />
          <span class="hidden sm:inline">{{ t.multiSearch.openAll }}</span>
        </button>
      </div>

      <!-- Bounded Scrollable Results Body -->
      <div class="max-h-72 overflow-y-auto overscroll-contain p-2">
        <!-- Tab 1: Local Bookmarks (Radar-Search 2-line result rows) -->
        <template v-if="activeTab === 'local'">
          <div v-if="pagedLocalMatches.length > 0" class="space-y-1">
            <button
              v-for="(item, idx) in pagedLocalMatches"
              :key="item.id"
              type="button"
              class="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors"
              :class="
                selectedResultIndex === idx
                  ? 'bg-primary/15 text-base-content ring-1 ring-primary/35'
                  : 'hover:bg-base-200/75'
              "
              @mouseenter="selectedResultIndex = idx"
              @click="recordVisit(item)"
            >
              <div
                class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-base-content/10"
                :class="iconBgStyle(item.icon) ? '' : 'bg-base-200/70'"
                :style="iconBgStyle(item.icon)"
              >
                <img
                  v-if="item.icon"
                  :src="resolveDisplayIconUrl(item.icon, effectivePrimaryHex)"
                  alt=""
                  class="h-4 w-4 rounded object-contain"
                />
                <Globe v-else class="h-4 w-4 opacity-60" />
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate text-sm font-medium">{{ item.title }}</span>
                  <span class="badge badge-ghost badge-xs shrink-0 max-w-28 truncate">
                    {{ categoryNameMap.get(item.categoryId) || '' }}
                  </span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs opacity-65">
                  <span v-if="item.description" class="truncate max-w-xs">{{ item.description }}</span>
                  <span class="shrink-0 font-mono text-[11px] opacity-80">{{ hostOf(item.url) }}</span>
                  <span
                    v-for="tg in (item.tags || []).slice(0, 2)"
                    :key="tg"
                    class="badge badge-primary badge-soft badge-xs"
                  >
                    #{{ tg }}
                  </span>
                </div>
              </div>

              <ExternalLink class="mt-1 h-3.5 w-3.5 shrink-0 opacity-45" />
            </button>
          </div>
          <div v-else class="flex flex-col items-center justify-center gap-1.5 py-8 text-xs opacity-60">
            <Search class="h-5 w-5 opacity-45" />
            <span>{{ searchQuery.trim() ? t.noLocalMatches : t.searchPlaceholder }}</span>
          </div>
        </template>

        <!-- Tab 2: Search Engines Row + Live Matching Keywords Below -->
        <template v-else-if="activeTab === 'web'">
          <div class="space-y-2.5">
            <!-- Engine Selector Pills -->
            <div class="flex flex-wrap items-center gap-1.5 border-b border-base-content/10 pb-2">
              <button
                v-for="(engine, idx) in enabledSearchEngines"
                :key="engine.id"
                type="button"
                class="btn btn-xs rounded-full gap-1.5"
                :class="
                  activeEngineIndex === idx
                    ? 'btn-primary shadow-xs'
                    : 'btn-ghost bg-base-200/70 hover:bg-base-200'
                "
                @click="activeEngineIndex = idx"
                @dblclick="runSearch(engine)"
              >
                <Globe class="h-3 w-3 shrink-0" />
                <span>{{ engine.name }}</span>
              </button>
            </div>

            <!-- Live Suggestions / Matching Keywords -->
            <div v-if="!searchQuery.trim()" class="flex flex-col items-center justify-center gap-1.5 py-6 text-xs opacity-60">
              <Search class="h-5 w-5 opacity-45" />
              <span>
                {{
                  settings.locale === 'zh'
                    ? '输入关键词获取搜索引擎实时匹配词…'
                    : 'Type a keyword to get live search suggestions…'
                }}
              </span>
            </div>

            <div v-else class="space-y-1">
              <!-- Direct Search Current Query Row -->
              <button
                type="button"
                class="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors hover:bg-base-200/75"
                :class="selectedSuggestIndex === -1 ? 'bg-primary/12 ring-1 ring-primary/30' : ''"
                @click="runSearch(activeEngine)"
              >
                <div class="flex min-w-0 items-center gap-2">
                  <Search class="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span class="truncate font-medium">{{ searchQuery.trim() }}</span>
                  <span class="badge badge-ghost badge-xs shrink-0">{{ activeEngine?.name }}</span>
                </div>
                <ArrowUpRight class="h-3.5 w-3.5 shrink-0 opacity-60" />
              </button>

              <!-- Loading Indicator -->
              <div
                v-if="suggestLoading && suggestions.length === 0"
                class="flex items-center justify-center gap-2 py-4 text-xs opacity-60"
              >
                <Loader2 class="h-3.5 w-3.5 animate-spin" />
                <span>{{ settings.locale === 'zh' ? '正在获取匹配词…' : 'Loading suggestions…' }}</span>
              </div>

              <!-- Autocomplete Suggestion Rows -->
              <div
                v-for="(kw, sIdx) in suggestions"
                :key="kw"
                class="group flex items-center gap-1 rounded-xl transition-colors"
                :class="
                  selectedSuggestIndex === sIdx
                    ? 'bg-primary/15 ring-1 ring-primary/35'
                    : 'hover:bg-base-200/75'
                "
                @mouseenter="selectedSuggestIndex = sIdx"
              >
                <button
                  type="button"
                  class="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left text-sm"
                  @click="runSearch(activeEngine, kw)"
                >
                  <Search class="h-3.5 w-3.5 shrink-0 opacity-45" />
                  <span class="truncate">{{ kw }}</span>
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle mr-1 h-6 w-6 min-h-0 opacity-50 hover:opacity-100"
                  :title="settings.locale === 'zh' ? '填入搜索框' : 'Fill into search box'"
                  @click.stop="searchQuery = kw; inputRef?.focus()"
                >
                  <ArrowUpLeft class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </template>

        <!-- Tab 3: Direct AI Jump -->
        <template v-else>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              v-for="ai in AI_JUMP_ENGINES"
              :key="ai.id"
              type="button"
              class="flex items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-200/50 px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-primary/10"
              @click="runSearch(ai)"
            >
              <div class="flex min-w-0 items-center gap-2">
                <Bot class="h-4 w-4 text-primary shrink-0" />
                <span class="truncate text-sm font-medium">{{ ai.name }}</span>
              </div>
              <ArrowUpRight class="h-3.5 w-3.5 shrink-0 opacity-55" />
            </button>
          </div>
        </template>
      </div>

      <!-- Radar-Search Bounded Footer: Pagination + Keyboard Hints -->
      <div
        class="flex items-center justify-between gap-2 border-t border-base-content/10 bg-base-200/45 px-3 py-1.5 text-[11px]"
      >
        <div v-if="activeTab === 'local' && totalPages > 1" class="flex items-center gap-1 tabular-nums">
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0"
            :disabled="currentPage <= 1"
            @click="currentPage--; selectedResultIndex = 0"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
          </button>
          <span class="opacity-75">{{ currentPage }} / {{ totalPages }}</span>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-square h-6 w-6 min-h-0"
            :disabled="currentPage >= totalPages"
            @click="currentPage++; selectedResultIndex = 0"
          >
            <ChevronRight class="h-3.5 w-3.5" />
          </button>
        </div>
        <div v-else class="opacity-55">
          {{ activeEngine?.name || 'Search' }}
        </div>

        <div class="hidden sm:flex items-center gap-1.5 opacity-60">
          <kbd class="kbd kbd-xs">Tab</kbd>
          <kbd class="kbd kbd-xs">Enter</kbd>
          <kbd class="kbd kbd-xs">Ctrl+Enter</kbd>
          <kbd class="kbd kbd-xs">Esc</kbd>
        </div>
      </div>
    </div>
  </div>

  <!-- ================================================================ -->
  <!-- FULL MODE: Pure Search Homepage                                  -->
  <!-- ================================================================ -->
  <section v-else class="mx-auto my-auto w-full max-w-3xl py-14 sm:py-24 transition-all">
    <div class="wallpaper-adaptive-text mb-8 text-center">
      <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight">
        {{ settings.siteTitle || t.appName }}
      </h1>
      <p class="mt-2 text-sm opacity-80">{{ t.appSubtitle }}</p>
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

      <div class="wallpaper-adaptive-text hidden sm:flex items-center gap-1 text-[11px] opacity-80">
        <kbd class="kbd kbd-xs">Tab</kbd>
        <span>Switch</span>
        <kbd class="kbd kbd-xs ml-1">Ctrl+Enter</kbd>
        <span>{{ t.searchAllEngines }}</span>
      </div>
    </div>

    <div
      class="join w-full rounded-2xl border border-base-content/15 shadow-lg transition-all focus-within:ring-2 focus-within:ring-primary/35 focus-within:border-primary/60"
      :class="surfaceClass"
    >
      <div class="flex flex-1 items-center pl-4">
        <Search class="h-4 w-4 shrink-0 opacity-55" />
        <input
          ref="inputRef"
          v-model="searchQuery"
          type="text"
          class="input input-ghost w-full border-0 bg-transparent text-sm sm:text-base focus:outline-none focus:bg-transparent"
          :placeholder="t.searchPlaceholder"
          @keydown="handleKeydown"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="btn btn-ghost btn-xs btn-circle mr-1"
          @click="searchQuery = ''; selectedResultIndex = 0; inputRef?.focus()"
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
