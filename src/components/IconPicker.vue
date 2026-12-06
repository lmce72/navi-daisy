<script setup lang="ts">
import { Globe, Loader2, Search } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'

const props = defineProps<{
  siteUrl?: string
  initialQuery?: string
}>()

const emit = defineEmits<{
  (e: 'select', iconUrl: string): void
}>()

const { activeProfile, t } = useNavigationStore()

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

const query = ref(props.initialQuery || '')
const selectedSource = ref<string>('')
const iconTint = ref<string>(activeProfile.value.accentColor || '#4c78dd')
const useTint = ref(true)
const loading = ref(false)
const results = ref<string[]>([])
let debounceTimer: number | null = null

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
  const d = encodeURIComponent(domain.value)
  return [
    {
      name: 'Google',
      url: `https://www.google.com/s2/favicons?domain=${d}&sz=64`,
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

function buildIconifyUrl(iconId: string): string {
  const [prefix, name] = iconId.split(':')
  if (!prefix || !name) return ''
  const base = `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`
  // Keep multi-color logos untouched; apply tint to monochrome icon packs when enabled
  if (useTint.value && prefix !== 'logos' && iconTint.value) {
    return `${base}?color=${encodeURIComponent(iconTint.value)}`
  }
  return base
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

if (query.value.trim()) {
  void runSearch()
}
</script>

<template>
  <div class="rounded-2xl border border-base-content/15 bg-base-200/45 p-3 space-y-3">
    <!-- Multi-source Favicon Quick Picker (when editing a site with URL) -->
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

      <!-- Monochrome Tint Control -->
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <label class="flex cursor-pointer items-center gap-1.5">
          <input v-model="useTint" type="checkbox" class="checkbox checkbox-primary checkbox-xs" />
          <span class="opacity-75">{{ t.iconPicker.iconColor }}</span>
        </label>
        <div v-if="useTint" class="flex items-center gap-1.5">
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
            class="h-5 w-7 cursor-pointer rounded border border-base-content/15 bg-transparent"
          />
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
          <img :src="buildIconifyUrl(iconId)" :alt="iconId" class="h-5 w-5 object-contain" loading="lazy" />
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
