<script setup lang="ts">
import { Globe, Loader2, Pin, RefreshCw, Search, Sparkles, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import {
  type IconifySvgData,
  fetchIconifyBatch,
  getCachedIconifySvg,
} from '../utils/iconifyCache'
import { isMulticolorIconPrefix } from '../utils/iconStyle'

const ICON_PICKER_DEFAULTS_KEY = 'navi_daisy_icon_picker_defaults_v1'

interface IconPickerDefaults {
  useTint: boolean
  iconTint: string
  selectedSource: string
}

function loadPickerDefaults(): Partial<IconPickerDefaults> {
  try {
    const raw = localStorage.getItem(ICON_PICKER_DEFAULTS_KEY)
    if (!raw) return {}
    return JSON.parse(raw) as Partial<IconPickerDefaults>
  } catch {
    return {}
  }
}

const props = defineProps<{
  siteUrl?: string
  initialQuery?: string
  initialDescription?: string
  tintColor?: string
}>()

const emit = defineEmits<{
  (e: 'select', iconUrl: string): void
  (e: 'update:tintColor', color: string): void
  (e: 'close'): void
}>()

const { settings, activeProfile, t, suggestIconKeywords, pushToast } = useNavigationStore()

const isZh = computed(() => settings.value.locale === 'zh')

const ICON_SOURCES = [
  { id: '', label: 'All (Iconify)' },
  { id: 'logos', label: 'Logos (Color)' },
  { id: 'simple-icons', label: 'Simple Icons (Si)' },
  { id: 'lucide', label: 'Lucide (Li)' },
  { id: 'ri', label: 'Remix Icons (Ri)' },
  { id: 'feather', label: 'Feather (Fi)' },
  { id: 'fa6-brands', label: 'FA Brands (Fab)' },
  { id: 'fa6-solid', label: 'FA Solid (Fas)' },
  { id: 'tabler', label: 'Tabler' },
] as const

const ICONIFY_HOSTS = [
  'https://api.iconify.design',
  'https://api.simplesvg.com',
  'https://api.unisvg.com',
] as const

const QUICK_SUGGESTIONS = ['github', 'sparkles', 'code', 'cloud', 'book', 'palette', 'video', 'music', 'terminal', 'rocket']

const savedDefaults = ref<Partial<IconPickerDefaults>>(loadPickerDefaults())

// Single unified input box for both direct Iconify search and AI recommendation
const query = ref((props.initialQuery || '').trim())
const selectedSource = ref<string>(savedDefaults.value.selectedSource ?? '')
const iconTint = ref<string>(
  savedDefaults.value.iconTint || props.tintColor || activeProfile.value.accentColor || '#4c78dd',
)
const useTint = ref<boolean>(savedDefaults.value.useTint ?? false)

const loading = ref(false)
const searchError = ref('')
const results = ref<string[]>([])
const svgRevision = ref(0)

const aiLoading = ref(false)
const aiKeywords = ref<string[]>([])
const aiUsedFallback = ref(false)
const aiError = ref('')

const inputRef = ref<HTMLInputElement | null>(null)
let debounceTimer: number | null = null
let activeAbort: AbortController | null = null

const hasNonAscii = (text: string) => /[^\x00-\x7F]/.test(text)

const isCurrentPinnedDefault = computed(() => {
  const d = savedDefaults.value
  return (
    d.useTint !== undefined &&
    d.useTint === useTint.value &&
    (d.selectedSource ?? '') === selectedSource.value &&
    (!useTint.value || d.iconTint === iconTint.value)
  )
})

function pinCurrentAsDefault() {
  const next: IconPickerDefaults = {
    useTint: useTint.value,
    iconTint: iconTint.value,
    selectedSource: selectedSource.value,
  }
  savedDefaults.value = next
  try {
    localStorage.setItem(ICON_PICKER_DEFAULTS_KEY, JSON.stringify(next))
  } catch {
    // ignore storage quota errors
  }
  pushToast(
    isZh.value ? '已将当前图标选项设为默认' : 'Saved current icon options as default',
    'success',
  )
}

watch(
  () => props.tintColor,
  (val) => {
    if (val) iconTint.value = val
  },
)

watch(iconTint, (val) => {
  emit('update:tintColor', val)
})

const domain = computed(() => {
  const raw = props.siteUrl?.trim()
  if (!raw) return ''
  try {
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    return new URL(normalized).hostname
  } catch {
    return ''
  }
})

const faviconProviders = computed(() => {
  if (!domain.value) return []
  const d = encodeURIComponent(domain.value.toLowerCase())
  const workerBase =
    typeof window !== 'undefined' && window.location.protocol.startsWith('http')
      ? ''
      : 'https://navi-daisy.rss-cf-proxy.workers.dev'
  return [
    {
      name: isZh.value ? 'Worker 永久缓存' : 'Worker Cache',
      url: `${workerBase}/api/favicon?domain=${d}`,
    },
    {
      name: 'DuckDuckGo',
      url: `https://icons.duckduckgo.com/ip3/${domain.value}.ico`,
    },
    {
      name: 'Icon Horse',
      url: `https://icon.horse/icon/${domain.value}`,
    },
    {
      name: 'Direct',
      url: `https://${domain.value}/favicon.ico`,
    },
  ]
})

function isMulticolor(iconId: string): boolean {
  const prefix = iconId.split(':')[0] || ''
  return isMulticolorIconPrefix(prefix)
}

function svgDataFor(iconId: string): IconifySvgData | undefined {
  // Touch reactive revision so template re-renders once batch JSON finishes loading
  void svgRevision.value
  return getCachedIconifySvg(iconId)
}

function buildIconifyUrl(iconId: string): string {
  const colonIdx = iconId.indexOf(':')
  if (colonIdx <= 0) return ''
  const prefix = iconId.slice(0, colonIdx)
  const name = iconId.slice(colonIdx + 1)
  if (!prefix || !name) return ''
  const base = `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`
  if (useTint.value && !isMulticolorIconPrefix(prefix) && iconTint.value) {
    return `${base}?color=${encodeURIComponent(iconTint.value)}`
  }
  return base
}

async function handleAiSuggest() {
  const promptText = [
    query.value.trim(),
    props.initialDescription?.trim() || '',
    domain.value ? `website ${domain.value}` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim()

  if (!promptText) {
    pushToast(
      isZh.value ? '请先在输入框中输入中文或英文描述' : 'Enter a description or keyword first',
      'warning',
    )
    return
  }

  aiLoading.value = true
  aiError.value = ''
  aiUsedFallback.value = false
  try {
    const res = await suggestIconKeywords(promptText)
    aiKeywords.value = res.keywords
    aiUsedFallback.value = !res.usedAi
    if (res.error) aiError.value = res.error
    if (res.keywords.length > 0) {
      query.value = res.keywords[0]!
      await runSearch(res.keywords[0]!)
    }
  } finally {
    aiLoading.value = false
  }
}

async function runSearch(overrideQuery?: string) {
  const q = (overrideQuery ?? query.value).trim()
  if (!q) {
    results.value = []
    searchError.value = ''
    return
  }

  if (activeAbort) {
    activeAbort.abort()
    activeAbort = null
  }
  const controller = new AbortController()
  activeAbort = controller

  loading.value = true
  searchError.value = ''

  const params = new URLSearchParams({
    query: q,
    limit: '48',
  })
  if (selectedSource.value) {
    params.set('prefixes', selectedSource.value)
  }

  let foundIcons: string[] | null = null
  for (const host of ICONIFY_HOSTS) {
    try {
      const res = await fetch(`${host}/search?${params.toString()}`, {
        signal: controller.signal,
      })
      if (!res.ok) continue
      const data = (await res.json()) as { icons?: string[] }
      if (controller.signal.aborted) return
      foundIcons = Array.isArray(data.icons) ? data.icons : []
      break
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return
    }
  }

  if (controller.signal.aborted) return

  if (foundIcons === null) {
    results.value = []
    searchError.value = isZh.value
      ? '图标源连接超时，请点击重试或检查网络'
      : 'Iconify search timed out. Please retry.'
    loading.value = false
    return
  }

  // Batch-fetch SVG bodies via Iconify JSON API (~3-6 requests total, zero HTTP 429, instant local tinting!)
  await fetchIconifyBatch(foundIcons, controller.signal)
  if (controller.signal.aborted) return

  results.value = foundIcons.filter((id) => Boolean(getCachedIconifySvg(id)))
  svgRevision.value += 1
  loading.value = false
}

function onInputEnter() {
  const q = query.value.trim()
  if (!q) return
  if (hasNonAscii(q)) {
    void handleAiSuggest()
  } else {
    void runSearch(q)
  }
}

function pickIcon(url: string) {
  emit('select', url)
  emit('close')
}

watch([query, selectedSource], ([q]) => {
  if (debounceTimer !== null) window.clearTimeout(debounceTimer)
  const trimmed = q.trim()
  if (!trimmed) {
    results.value = []
    searchError.value = ''
    return
  }
  if (hasNonAscii(trimmed)) return
  debounceTimer = window.setTimeout(() => {
    void runSearch(trimmed)
  }, 280)
})

function onWindowKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onWindowKeydown, true)
  inputRef.value?.focus()
  const init = query.value.trim()
  if (init) {
    if (hasNonAscii(init)) {
      void handleAiSuggest()
    } else {
      void runSearch(init)
    }
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeydown, true)
  if (debounceTimer !== null) window.clearTimeout(debounceTimer)
  if (activeAbort) activeAbort.abort()
})
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[1100] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm"
      @mousedown.self="emit('close')"
    >
      <div
        class="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-base-content/15 bg-base-100 shadow-2xl"
        @click.stop
      >
        <!-- Header -->
        <div class="flex items-center justify-between gap-2 border-b border-base-content/10 px-4 py-3">
          <div class="flex items-center gap-2">
            <Sparkles class="h-4 w-4 text-primary" />
            <h3 class="text-sm font-bold">
              {{ isZh ? '在线图标选择器' : 'Online Icon Picker' }}
            </h3>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle"
            :aria-label="isZh ? '关闭' : 'Close'"
            @click="emit('close')"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Body -->
        <div class="flex-1 overflow-y-auto p-4 space-y-3.5">
          <!-- Multi-source Favicon Quick Picker -->
          <div v-if="faviconProviders.length > 0" class="space-y-1.5">
            <div class="text-[11px] font-semibold opacity-65">{{ t.iconPicker.faviconSources }}</div>
            <div class="grid grid-cols-4 gap-2">
              <button
                v-for="fav in faviconProviders"
                :key="fav.name"
                type="button"
                class="flex flex-col items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/55 p-2 text-[11px] transition-colors hover:border-primary/50 hover:bg-primary/10"
                @click="pickIcon(fav.url)"
              >
                <img :src="fav.url" alt="" class="h-5 w-5 rounded object-contain" />
                <span class="max-w-full truncate opacity-75">{{ fav.name }}</span>
              </button>
            </div>
          </div>

          <!-- Single Unified Search Input + Single AI Recommend Button -->
          <div class="space-y-2">
            <div class="flex flex-col gap-2 sm:flex-row">
              <div class="join flex-1">
                <div class="relative flex-1 join-item">
                  <Search class="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 opacity-55" />
                  <input
                    ref="inputRef"
                    v-model="query"
                    type="text"
                    class="input input-bordered input-sm w-full rounded-r-none pl-8 pr-7"
                    :placeholder="
                      isZh
                        ? '搜英文图标，或输中文点 AI 推荐…'
                        : 'Search icons, or click AI Recommend…'
                    "
                    @keydown.enter.prevent="onInputEnter"
                  />
                  <button
                    v-if="query"
                    type="button"
                    class="btn btn-ghost btn-xs btn-circle absolute top-1/2 right-1 h-5 w-5 min-h-0 -translate-y-1/2 opacity-60 hover:opacity-100"
                    @click="query = ''; results = []; aiKeywords = []"
                  >
                    <X class="h-3 w-3" />
                  </button>
                </div>
                <button
                  type="button"
                  class="btn btn-primary btn-sm join-item gap-1.5 shrink-0"
                  :disabled="aiLoading"
                  @click="handleAiSuggest"
                >
                  <Loader2 v-if="aiLoading" class="h-3.5 w-3.5 animate-spin" />
                  <Sparkles v-else class="h-3.5 w-3.5" />
                  <span>{{ aiLoading ? t.iconPicker.aiThinking : (isZh ? 'AI 推荐' : 'AI Suggest') }}</span>
                </button>
              </div>

              <select v-model="selectedSource" class="select select-bordered select-sm sm:w-40">
                <option v-for="src in ICON_SOURCES" :key="src.id" :value="src.id">
                  {{ src.id === '' ? t.iconPicker.sourceAll : src.label }}
                </option>
              </select>
            </div>

            <!-- AI Suggested Keyword Chips -->
            <div v-if="aiKeywords.length > 0" class="space-y-1 rounded-xl border border-primary/20 bg-primary/5 px-2.5 py-2">
              <div class="flex flex-wrap items-center gap-1">
                <span class="text-[11px] font-medium opacity-70 mr-1">{{ t.iconPicker.aiKeywords }}:</span>
                <button
                  v-for="kw in aiKeywords"
                  :key="kw"
                  type="button"
                  class="btn btn-xs h-5 min-h-0 rounded-full px-2.5 text-[11px]"
                  :class="query === kw ? 'btn-primary' : 'btn-ghost bg-base-100/90'"
                  @click="query = kw; runSearch(kw)"
                >
                  {{ kw }}
                </button>
              </div>
              <div v-if="aiUsedFallback" class="text-[10.5px] opacity-65">
                {{ t.iconPicker.aiFallbackTip }}
                <span v-if="aiError" class="text-warning ml-1">({{ aiError }})</span>
              </div>
            </div>

            <!-- Monochrome Tint Control + Pin Default (100% local inline SVG tinting, zero network delay!) -->
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-base-200/45 px-3 py-2 text-xs">
              <label class="flex cursor-pointer items-center gap-1.5">
                <input v-model="useTint" type="checkbox" class="checkbox checkbox-primary checkbox-xs" />
                <span class="opacity-80">{{ t.iconPicker.iconColor }}</span>
              </label>
              <div class="flex items-center gap-1.5">
                <template v-if="useTint">
                  <button
                    type="button"
                    class="h-4 w-4 rounded-full border border-base-content/25 bg-white"
                    title="#ffffff"
                    @click="iconTint = '#ffffff'"
                  />
                  <button
                    type="button"
                    class="h-4 w-4 rounded-full border border-base-content/25 bg-slate-900"
                    title="#0f172a"
                    @click="iconTint = '#0f172a'"
                  />
                  <button
                    type="button"
                    class="h-4 w-4 rounded-full border border-base-content/25"
                    :style="{ backgroundColor: activeProfile.accentColor }"
                    title="Accent"
                    @click="iconTint = activeProfile.accentColor"
                  />
                  <input
                    v-model="iconTint"
                    type="color"
                    class="color-circle h-4 w-4 border border-base-content/25"
                  />
                </template>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                  :class="isCurrentPinnedDefault ? 'bg-primary/15 text-primary' : 'opacity-65 hover:opacity-100'"
                  :title="isZh ? '将当前状态设为默认' : 'Set current state as default'"
                  @click="pinCurrentAsDefault"
                >
                  <Pin class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <!-- Results Area (True Inline SVG from Batch JSON API) -->
          <div v-if="loading" class="flex items-center justify-center gap-2 py-10 text-xs opacity-70">
            <Loader2 class="h-4 w-4 animate-spin text-primary" />
            <span>{{ t.iconPicker.searching }}</span>
          </div>

          <div
            v-else-if="searchError"
            class="flex flex-col items-center justify-center gap-2 rounded-2xl border border-warning/30 bg-warning/10 py-6 text-xs"
          >
            <span>{{ searchError }}</span>
            <button type="button" class="btn btn-xs btn-outline gap-1" @click="runSearch()">
              <RefreshCw class="h-3 w-3" />
              <span>{{ isZh ? '重试搜索' : 'Retry' }}</span>
            </button>
          </div>

          <div
            v-else-if="results.length > 0"
            class="grid max-h-72 grid-cols-6 gap-2 overflow-y-auto pr-1 sm:grid-cols-8"
          >
            <button
              v-for="iconId in results"
              :key="iconId"
              type="button"
              class="flex h-11 w-full items-center justify-center rounded-xl border border-base-content/10 bg-base-200/50 p-1.5 text-base-content transition-all hover:scale-105 hover:border-primary/60 hover:bg-primary/10"
              :title="iconId"
              @click="pickIcon(buildIconifyUrl(iconId))"
            >
              <svg
                v-if="svgDataFor(iconId)"
                xmlns="http://www.w3.org/2000/svg"
                :viewBox="`${svgDataFor(iconId)!.left} ${svgDataFor(iconId)!.top} ${svgDataFor(iconId)!.width} ${svgDataFor(iconId)!.height}`"
                class="h-6 w-6 shrink-0"
                :style="useTint && !isMulticolor(iconId) ? { color: iconTint } : undefined"
                v-html="svgDataFor(iconId)!.body"
              />
            </button>
          </div>

          <div v-else-if="query.trim() && hasNonAscii(query)" class="rounded-2xl border border-primary/20 bg-primary/5 py-6 text-center text-xs space-y-2">
            <p class="opacity-75">
              {{ isZh ? '检测到中文关键词，点击「AI 推荐」自动匹配英文图标库' : 'Click AI Suggest to match icons for your query' }}
            </p>
            <button type="button" class="btn btn-primary btn-xs gap-1" @click="handleAiSuggest">
              <Sparkles class="h-3 w-3" />
              <span>{{ isZh ? 'AI 推荐' : 'AI Suggest' }}</span>
            </button>
          </div>

          <div v-else-if="query.trim()" class="py-8 text-center text-xs opacity-65">
            {{ t.iconPicker.noResults }}
          </div>

          <!-- Empty State: Quick Popular Keywords -->
          <div v-else class="space-y-2.5 py-2">
            <div class="flex items-center gap-1.5 text-xs opacity-65">
              <Globe class="h-3.5 w-3.5 shrink-0" />
              <span>{{ t.iconPicker.hint }}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="kw in QUICK_SUGGESTIONS"
                :key="kw"
                type="button"
                class="btn btn-xs rounded-full btn-ghost bg-base-200/70 hover:btn-primary"
                @click="query = kw; runSearch(kw)"
              >
                {{ kw }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
