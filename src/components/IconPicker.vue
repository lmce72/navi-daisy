<script setup lang="ts">
import { Globe, Loader2, Pin, Search, Sparkles } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'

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
}>()

const { settings, activeProfile, t, suggestIconKeywords, pushToast } = useNavigationStore()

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

const MULTICOLOR_PREFIXES = new Set([
  'logos',
  'fluent-emoji',
  'fluent-emoji-flat',
  'noto',
  'twemoji',
  'vscode-icons',
  'skill-icons',
  'flat-color-icons',
  'circle-flags',
  'flag',
  'emojione',
  'openmoji',
  'streamline-emojis',
  'devicon',
  'cif',
])

const aiDescription = ref('')
const aiLoading = ref(false)
const aiKeywords = ref<string[]>([])
const aiUsedFallback = ref(false)
const aiError = ref('')

const savedDefaults = ref<Partial<IconPickerDefaults>>(loadPickerDefaults())

const query = ref('')
const selectedSource = ref<string>(savedDefaults.value.selectedSource ?? '')
const iconTint = ref<string>(
  savedDefaults.value.iconTint || props.tintColor || activeProfile.value.accentColor || '#4c78dd',
)
const useTint = ref<boolean>(savedDefaults.value.useTint ?? false)
const loading = ref(false)
const results = ref<string[]>([])
let debounceTimer: number | null = null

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
    settings.value.locale === 'zh'
      ? '已将当前图标选项设为默认'
      : 'Saved current icon options as default',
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
      name: settings.value.locale === 'zh' ? 'Worker 永久缓存' : 'Worker Cache',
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

function buildIconifyUrl(iconId: string, host = 'https://api.iconify.design'): string {
  const colonIdx = iconId.indexOf(':')
  if (colonIdx <= 0) return ''
  const prefix = iconId.slice(0, colonIdx)
  const name = iconId.slice(colonIdx + 1)
  if (!prefix || !name) return ''
  const base = `${host}/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`
  if (useTint.value && !MULTICOLOR_PREFIXES.has(prefix) && iconTint.value) {
    return `${base}?color=${encodeURIComponent(iconTint.value)}`
  }
  return base
}

function onIconImgError(e: Event, iconId: string) {
  const img = e.target as HTMLImageElement | null
  if (!img) return
  const step = Number(img.dataset.fallbackStep || '0')
  if (step === 0) {
    img.dataset.fallbackStep = '1'
    img.src = buildIconifyUrl(iconId, 'https://api.simplesvg.com')
  } else if (step === 1) {
    img.dataset.fallbackStep = '2'
    img.src = buildIconifyUrl(iconId, 'https://api.unisvg.com')
  }
}

async function handleAiSuggest() {
  if (!aiDescription.value.trim()) return
  aiLoading.value = true
  aiError.value = ''
  aiUsedFallback.value = false
  const res = await suggestIconKeywords(aiDescription.value)
  aiLoading.value = false
  aiKeywords.value = res.keywords
  aiUsedFallback.value = !res.usedAi
  if (res.error) aiError.value = res.error
  if (res.keywords.length > 0) {
    query.value = res.keywords[0]!
    void runSearch()
  }
}

async function runSearch() {
  const q = query.value.trim()
  if (!q) {
    results.value = []
    return
  }
  loading.value = true
  try {
    const params = new URLSearchParams({
      query: q,
      limit: '36',
    })
    if (selectedSource.value) {
      params.set('prefixes', selectedSource.value)
    }
    const res = await fetch(`https://api.iconify.design/search?${params.toString()}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { icons?: string[] }
    results.value = Array.isArray(data.icons) ? data.icons : []
  } catch {
    results.value = []
  } finally {
    loading.value = false
  }
}

watch([query, selectedSource], () => {
  if (debounceTimer !== null) window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => {
    void runSearch()
  }, 300)
})
</script>

<template>
  <div class="rounded-2xl border border-base-content/15 bg-base-200/45 p-3 space-y-3">
    <!-- Multi-source Favicon Quick Picker -->
    <div v-if="faviconProviders.length > 0" class="space-y-1.5">
      <div class="text-[11px] font-semibold opacity-65">{{ t.iconPicker.faviconSources }}</div>
      <div class="grid grid-cols-4 gap-1.5">
        <button
          v-for="fav in faviconProviders"
          :key="fav.name"
          type="button"
          class="flex flex-col items-center gap-1 rounded-xl border border-base-content/10 bg-base-100/80 p-2 text-[11px] transition-colors hover:border-primary/50 hover:bg-primary/10"
          @click="emit('select', fav.url)"
        >
          <img :src="fav.url" alt="" class="h-5 w-5 rounded object-contain" />
          <span class="truncate opacity-75">{{ fav.name }}</span>
        </button>
      </div>
    </div>

    <!-- AI Description -> Icon Keywords Bar -->
    <div class="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-2.5">
      <div class="join w-full">
        <input
          v-model="aiDescription"
          type="text"
          class="input input-bordered input-xs join-item flex-1 bg-base-100"
          :placeholder="t.iconPicker.aiPromptPlaceholder"
          @keydown.enter.prevent="handleAiSuggest"
        />
        <button
          type="button"
          class="btn btn-primary btn-xs join-item gap-1"
          :disabled="aiLoading || !aiDescription.trim()"
          @click="handleAiSuggest"
        >
          <Loader2 v-if="aiLoading" class="h-3 w-3 animate-spin" />
          <Sparkles v-else class="h-3 w-3" />
          <span>{{ aiLoading ? t.iconPicker.aiThinking : t.iconPicker.aiSuggest }}</span>
        </button>
      </div>

      <!-- AI Suggested Keyword Chips -->
      <div v-if="aiKeywords.length > 0" class="space-y-1">
        <div class="flex flex-wrap items-center gap-1">
          <span class="text-[10px] opacity-65 mr-0.5">{{ t.iconPicker.aiKeywords }}:</span>
          <button
            v-for="kw in aiKeywords"
            :key="kw"
            type="button"
            class="btn btn-xs h-5 min-h-0 rounded-full px-2 text-[11px]"
            :class="query === kw ? 'btn-primary' : 'btn-ghost bg-base-100/80'"
            @click="query = kw; runSearch()"
          >
            {{ kw }}
          </button>
        </div>
        <div v-if="aiUsedFallback" class="text-[10px] opacity-60">
          {{ t.iconPicker.aiFallbackTip }}
          <span v-if="aiError" class="text-warning ml-1">({{ aiError }})</span>
        </div>
      </div>
    </div>

    <!-- Online Iconify Search -->
    <div class="space-y-2">
      <div class="flex flex-col gap-2 sm:flex-row">
        <div class="relative flex-1">
          <Search class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 opacity-55" />
          <input
            v-model="query"
            type="text"
            class="input input-bordered input-xs w-full pl-8"
            :placeholder="t.iconPicker.searchPlaceholder"
          />
        </div>
        <select v-model="selectedSource" class="select select-bordered select-xs sm:w-40">
          <option v-for="src in ICON_SOURCES" :key="src.id" :value="src.id">
            {{ src.id === '' ? t.iconPicker.sourceAll : src.label }}
          </option>
        </select>
      </div>

      <!-- Monochrome Tint Control + Pin Current State as Default -->
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <label class="flex cursor-pointer items-center gap-1.5">
          <input v-model="useTint" type="checkbox" class="checkbox checkbox-primary checkbox-xs" />
          <span class="opacity-75">{{ t.iconPicker.iconColor }}</span>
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
            :title="settings.locale === 'zh' ? '将当前状态设为默认' : 'Set current state as default'"
            @click="pinCurrentAsDefault"
          >
            <Pin class="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <!-- Search Results Grid -->
      <div v-if="loading" class="flex items-center justify-center gap-2 py-6 text-xs opacity-65">
        <Loader2 class="h-4 w-4 animate-spin" />
        <span>{{ t.iconPicker.searching }}</span>
      </div>

      <div
        v-else-if="results.length > 0"
        class="grid max-h-44 grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-8"
      >
        <button
          v-for="iconId in results"
          :key="iconId"
          type="button"
          class="flex h-10 w-full items-center justify-center rounded-xl border border-base-content/10 bg-base-100/80 p-1.5 transition-all hover:scale-105 hover:border-primary/60 hover:bg-primary/10"
          :title="iconId"
          @click="emit('select', buildIconifyUrl(iconId))"
        >
          <img
            :src="buildIconifyUrl(iconId)"
            :alt="iconId"
            class="h-5 w-5 object-contain"
            loading="lazy"
            @error="onIconImgError($event, iconId)"
          />
        </button>
      </div>

      <div v-else-if="query.trim()" class="py-4 text-center text-xs opacity-60">
        {{ t.iconPicker.noResults }}
      </div>

      <div v-else class="flex items-center gap-1.5 py-2 text-[11px] opacity-60">
        <Globe class="h-3.5 w-3.5 shrink-0" />
        <span>{{ t.iconPicker.hint }}</span>
      </div>
    </div>
  </div>
</template>
