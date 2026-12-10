<script setup lang="ts">
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dices,
  Cloud,
  Code2,
  Compass,
  Download,
  Flame,
  Folder,
  FolderPlus,
  Grid2x2,
  History,
  Image,
  KeyRound,
  Languages,
  LayoutDashboard,
  LayoutGrid,
  LayoutList,
  Layers,
  Loader2,
  Lock,
  Monitor,
  Moon,
  Palette,
  Pin,
  Pipette,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  Settings,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  SquareMousePointer,
  Sun,
  Table2,
  Tag,
  Trash2,
  Type,
  Upload,
  Wrench,
  X,
} from 'lucide-vue-next'
import { type Component, computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { BORDER_ACCENT_PRESETS, CJK_FONT_PRESETS, LATIN_FONT_PRESETS } from '../data/defaults'
import type {
  BgMeshPreset,
  BgType,
  CategoryViewMode,
  ColorMode,
  SettingsSectionId,
  SurfaceStyle,
  ViewMode,
} from '../types/navigation'
import { buildStyledIcon } from '../utils/iconStyle'
import { getViewComboBlockedReason, isViewComboAllowed } from '../utils/viewModes'
import { extractWallpaperPalette } from '../utils/wallpaperColor'
import AppIcon from './AppIcon.vue'
import IconPicker from './IconPicker.vue'

const props = defineProps<{
  open: boolean
  initialSection?: SettingsSectionId | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'open-startup'): void
  (e: 'open-install-ext'): void
}>()

const {
  settings,
  profiles,
  activeProfile,
  searchEngines,
  cloudFonts,
  aiConfig,
  isExtensionRuntime,
  diyMode,
  t,
  toggleDiyMode,
  selectProfile,
  updateActiveProfile,
  setDefaultViewCombo,
  createCustomProfile,
  deleteProfile,
  fetchCloudFonts,
  uploadCloudFont,
  applyCloudFont,
  deleteCloudFont,
  toggleSearchEngine,
  addSearchEngine,
  removeSearchEngine,
  resetToDefaults,
} = useNavigationStore()

interface SettingsCategoryItem {
  id: SettingsSectionId
  icon: Component
  iconBgClass: string
  titleZh: string
  titleEn: string
  descZh: string
  descEn: string
}

const SETTINGS_CATEGORIES: SettingsCategoryItem[] = [
  {
    id: 'theme',
    icon: Palette,
    iconBgClass: 'bg-primary/15 text-primary',
    titleZh: '主题与外观',
    titleEn: 'Theme & Appearance',
    descZh: '站点标题、氛围方案、深浅色模式、主色调与壁纸取色',
    descEn: 'Site title, atmosphere profiles, dark/light mode & accent color',
  },
  {
    id: 'background',
    icon: Image,
    iconBgClass: 'bg-info/15 text-info',
    titleZh: '背景与卡片材质',
    titleEn: 'Background & Surface',
    descZh: '网格光晕、纯色渐变、自定义壁纸与毛玻璃透明度',
    descEn: 'Mesh gradients, custom colors, wallpaper blur/dim & card glass',
  },
  {
    id: 'layout',
    icon: LayoutGrid,
    iconBgClass: 'bg-secondary/15 text-secondary',
    titleZh: '视图与排版布局',
    titleEn: 'Views & Grid Layout',
    descZh: '默认分类/网址视图、每行卡片数、类内图标列数与磁贴等高',
    descEn: 'Default views, desktop/mobile cards per row & uniform tile height',
  },
  {
    id: 'typography',
    icon: Type,
    iconBgClass: 'bg-accent/15 text-accent',
    titleZh: '缩放、图标与字体',
    titleEn: 'Scale, Icons & Fonts',
    descZh: '界面缩放、基础字号、图标去框样式、中英文字体与云字体',
    descEn: 'UI scale, base font size, favicon frame style & cloud fonts',
  },
  {
    id: 'modules',
    icon: SlidersHorizontal,
    iconBgClass: 'bg-success/15 text-success',
    titleZh: '首页组件与顶栏按钮',
    titleEn: 'Widgets & Top Bar',
    descZh: '顶栏快捷按钮显隐、时钟看板、浏览器快捷入口与置顶/历史叠卡',
    descEn: 'Top bar buttons, clock, board, shortcuts & pinned/history cards',
  },
  {
    id: 'searchAi',
    icon: Search,
    iconBgClass: 'bg-warning/15 text-warning',
    titleZh: '搜索引擎与 AI 接口',
    titleEn: 'Search & AI API',
    descZh: '自定义搜索引擎列表与 OpenAI / DeepSeek / Gemini 接口配置',
    descEn: 'Custom search engines & OpenAI-compatible AI endpoint settings',
  },
  {
    id: 'general',
    icon: Settings2,
    iconBgClass: 'bg-base-content/10 text-base-content',
    titleZh: '通用、扩展与重置',
    titleEn: 'General, Extension & Reset',
    descZh: '语言、手机端列表模式、安装浏览器扩展、开屏页与恢复默认',
    descEn: 'Language, mobile mode, browser extension, startup & reset',
  },
]

const activeSection = ref<SettingsSectionId | null>(props.initialSection ?? null)
const drawerScrollRef = ref<HTMLElement | null>(null)

const activeCategoryMeta = computed(
  () => SETTINGS_CATEGORIES.find((c) => c.id === activeSection.value) ?? null,
)

function openSection(id: SettingsSectionId) {
  activeSection.value = id
  nextTick(() => {
    if (drawerScrollRef.value) drawerScrollRef.value.scrollTop = 0
  })
}

function goBackToRoot() {
  activeSection.value = null
  nextTick(() => {
    if (drawerScrollRef.value) drawerScrollRef.value.scrollTop = 0
  })
}

watch(
  () => [props.open, props.initialSection] as const,
  ([isOpen, initSec]) => {
    if (isOpen) {
      activeSection.value = initSec ?? null
      nextTick(() => {
        if (drawerScrollRef.value) drawerScrollRef.value.scrollTop = 0
      })
    } else {
      activeSection.value = null
    }
  },
  { immediate: true },
)

function onSettingsEsc(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open && activeSection.value !== null) {
    e.stopImmediatePropagation()
    goBackToRoot()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onSettingsEsc, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onSettingsEsc, true)
})

const BROWSER_SHORTCUT_ICONS = {
  bookmarks: Bookmark,
  history: History,
  downloads: Download,
  extensions: Puzzle,
  settings: Settings,
  passwords: KeyRound,
  devtools: Code2,
} as const

const uploadingFont = ref<'latin' | 'cjk' | null>(null)
const wallpaperPalette = ref<string[]>([])
const extractingWallpaper = ref(false)

async function refreshWallpaperPalette(autoApply = false) {
  const src = activeProfile.value.bgImage?.trim()
  if (!src || activeProfile.value.bgType !== 'image') {
    wallpaperPalette.value = []
    return
  }
  extractingWallpaper.value = true
  const colors = await extractWallpaperPalette(src)
  extractingWallpaper.value = false
  wallpaperPalette.value = colors
  if (autoApply && colors.length > 0) {
    updateActiveProfile({ accentColor: colors[0]! })
  }
}

watch(
  () => [props.open, activeProfile.value.bgType, activeProfile.value.bgImage] as const,
  ([isOpen, bgType, bgImage]) => {
    if (isOpen && bgType === 'image' && bgImage?.trim()) {
      void refreshWallpaperPalette(false)
    } else if (bgType !== 'image') {
      wallpaperPalette.value = []
    }
  },
  { immediate: true },
)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void fetchCloudFonts()
    }
  },
  { immediate: true },
)

async function handleFontUpload(e: Event, target: 'latin' | 'cjk') {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  uploadingFont.value = target
  await uploadCloudFont(file, target)
  uploadingFont.value = null
  input.value = ''
}

function selectLatinPreset(family: string) {
  settings.value.fonts.latinFamily = family
  settings.value.fonts.latinUrl = ''
}

function selectCjkPreset(family: string) {
  settings.value.fonts.cjkFamily = family
  settings.value.fonts.cjkUrl = ''
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.round(bytes / 1024)} KB`
}

const PROFILE_ICONS = ['sparkles', 'moon', 'waves', 'sunset', 'leaf', 'square', 'orbit', 'palette', 'star'] as const
const showProfileIconPicker = ref(false)
const profileIconColor = ref<string>(activeProfile.value.accentColor || '#4c78dd')

function applyProfileIconColor(hex: string) {
  profileIconColor.value = hex
  updateActiveProfile({ icon: buildStyledIcon(activeProfile.value.icon || 'sparkles', { fg: hex }) })
}

const colorModes: Array<{ id: ColorMode; icon: typeof Monitor }> = [
  { id: 'system', icon: Monitor },
  { id: 'light', icon: Sun },
  { id: 'dark', icon: Moon },
]

const bgTypes: Array<{ id: BgType; labelKey: 'bgNone' | 'bgMesh' | 'bgColor' | 'bgImage' }> = [
  { id: 'none', labelKey: 'bgNone' },
  { id: 'mesh', labelKey: 'bgMesh' },
  { id: 'color', labelKey: 'bgColor' },
  { id: 'image', labelKey: 'bgImage' },
]

const meshPresets: BgMeshPreset[] = ['aurora', 'midnight', 'sunset', 'ocean', 'forest']
const surfaceOptions: SurfaceStyle[] = ['glass', 'solid', 'minimal', 'neon']

const AI_PRESETS = [
  { name: 'OpenAI', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
  { name: 'DeepSeek', endpoint: 'https://api.deepseek.com/v1/chat/completions', model: 'deepseek-chat' },
  { name: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'google/gemini-2.5-flash' },
  {
    name: 'Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-2.5-flash',
  },
  { name: 'Ollama', endpoint: 'http://localhost:11434/v1/chat/completions', model: 'qwen2.5:7b' },
] as const

const newEngine = reactive({
  name: '',
  urlTemplate: '',
})

function handleAddEngine() {
  if (!newEngine.name.trim() || !newEngine.urlTemplate.includes('{q}')) return
  addSearchEngine(newEngine.name, newEngine.urlTemplate)
  newEngine.name = ''
  newEngine.urlTemplate = ''
}

function handleWallpaperUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    const img = new window.Image()
    img.onload = () => {
      const maxDim = 1920
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, 0, 0, width, height)
      updateActiveProfile({
        bgType: 'image',
        bgImage: canvas.toDataURL('image/webp', 0.82),
      })
    }
    img.src = String(reader.result || '')
  }
  reader.readAsDataURL(file)
}
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-[85] flex justify-end">
    <div
      class="fixed inset-0 bg-black/45 backdrop-blur-xs"
      @click="emit('close')"
    />

    <aside
      class="relative z-10 flex h-full w-full sm:w-[25rem] flex-col sm:border-l border-base-content/10 bg-base-100 text-base-content shadow-2xl"
    >
      <!-- Sticky Top Header -->
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-base-content/10 px-5 py-3.5">
        <div v-if="!activeCategoryMeta" class="flex min-w-0 items-center gap-2.5">
          <h2 class="shrink-0 text-lg font-bold leading-snug">{{ t.settings }}</h2>
          <button
            type="button"
            data-diy-toggle="true"
            class="btn btn-xs h-7 gap-1.5 rounded-full px-2.5"
            :class="diyMode ? 'btn-primary shadow-sm' : 'btn-ghost border border-base-content/15 bg-base-200/75 hover:border-primary/45 hover:text-primary'"
            :title="settings.locale === 'zh' ? '进入页面 DIY 自定义模式' : 'Toggle Page DIY Customizer Mode'"
            @click="toggleDiyMode(); emit('close')"
          >
            <SquareMousePointer class="h-3.5 w-3.5 shrink-0" />
            <span class="leading-snug">{{ settings.locale === 'zh' ? '自定义模式' : 'DIY Mode' }}</span>
          </button>
        </div>

        <div v-else class="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-circle -ml-1.5 shrink-0"
            :title="settings.locale === 'zh' ? '返回设置目录' : 'Back to Settings'"
            @click="goBackToRoot"
          >
            <ChevronLeft class="h-5 w-5" />
          </button>
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
            :class="activeCategoryMeta.iconBgClass"
          >
            <component :is="activeCategoryMeta.icon" class="h-4 w-4" />
          </span>
          <h2 class="truncate text-base font-bold leading-snug">
            {{ settings.locale === 'zh' ? activeCategoryMeta.titleZh : activeCategoryMeta.titleEn }}
          </h2>
        </div>

        <button type="button" class="btn btn-ghost btn-sm btn-circle shrink-0" @click="emit('close')">
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Scrollable Body -->
      <div ref="drawerScrollRef" class="flex-1 overflow-y-auto p-5">
        <!-- Level 1: Phone-Style Settings Category Directory -->
        <div v-if="activeSection === null" class="space-y-3">
          <div class="overflow-hidden rounded-2xl border border-base-content/10 bg-base-200/35 divide-y divide-base-content/8">
            <button
              v-for="cat in SETTINGS_CATEGORIES"
              :key="cat.id"
              type="button"
              class="group flex w-full items-center gap-3.5 px-3.5 py-3.5 text-left transition-colors hover:bg-base-content/6 active:bg-base-content/10"
              @click="openSection(cat.id)"
            >
              <span
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105"
                :class="cat.iconBgClass"
              >
                <component :is="cat.icon" class="h-5 w-5" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-semibold leading-snug">
                  {{ settings.locale === 'zh' ? cat.titleZh : cat.titleEn }}
                </span>
                <span class="mt-0.5 block line-clamp-2 text-xs leading-snug opacity-65">
                  {{ settings.locale === 'zh' ? cat.descZh : cat.descEn }}
                </span>
              </span>
              <ChevronRight class="h-4 w-4 shrink-0 opacity-45 transition-all group-hover:translate-x-0.5 group-hover:opacity-85" />
            </button>
          </div>
        </div>

        <!-- Level 2: Theme & Appearance -->
        <div v-else-if="activeSection === 'theme'" class="space-y-6">
        <!-- 0. Custom Homepage Title (Header Line 1) -->
        <div class="space-y-1.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.siteTitle }}
          </h3>
          <input
            v-model="settings.siteTitle"
            type="text"
            class="input input-bordered input-sm w-full"
            placeholder="AstroScope Navi"
          />
        </div>

        <!-- 1. Composite Atmosphere Profiles -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
              {{ t.drawer.profiles }}
            </h3>
            <button
              type="button"
              class="btn btn-primary btn-xs gap-1"
              @click="createCustomProfile()"
            >
              <Plus class="h-3 w-3" />
              {{ t.drawer.newProfile }}
            </button>
          </div>

          <div class="grid grid-cols-2 gap-1.5">
            <button
              v-for="prof in profiles"
              :key="prof.id"
              type="button"
              class="btn btn-xs justify-start gap-1.5"
              :class="activeProfile.id === prof.id ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
              @click="selectProfile(prof.id)"
            >
              <AppIcon :name="prof.icon" size-class="h-3.5 w-3.5" />
              <span class="truncate">{{ prof.name }}</span>
            </button>
          </div>

          <!-- Active Profile Symbolic Icon, Name & Delete -->
          <div class="space-y-2 rounded-xl bg-base-200/50 p-2">
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square bg-base-100/80 border border-base-content/10"
                :title="t.iconPicker.open"
                @click="showProfileIconPicker = !showProfileIconPicker"
              >
                <AppIcon :name="activeProfile.icon" size-class="h-4 w-4 text-primary" />
              </button>
              <input
                :value="activeProfile.name"
                type="text"
                class="input input-bordered input-xs flex-1"
                :placeholder="t.drawer.profileName"
                @input="updateActiveProfile({ name: ($event.target as HTMLInputElement).value })"
              />
              <input
                :value="profileIconColor"
                type="color"
                class="color-circle h-6 w-6 shrink-0 border border-base-content/20"
                :title="t.iconPicker.iconColor"
                @input="applyProfileIconColor(($event.target as HTMLInputElement).value)"
              />
              <button
                v-if="profiles.length > 1"
                type="button"
                class="btn btn-ghost btn-xs btn-square text-error"
                :title="t.drawer.deleteProfile"
                @click="deleteProfile(activeProfile.id)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>

            <!-- Quick Lucide Symbolic Icons for Atmosphere -->
            <div class="flex flex-wrap gap-1 pt-0.5">
              <button
                v-for="ic in PROFILE_ICONS"
                :key="ic"
                type="button"
                class="btn btn-xs btn-square"
                :class="activeProfile.icon === ic ? 'btn-primary' : 'btn-ghost bg-base-100/80'"
                @click="updateActiveProfile({ icon: ic })"
              >
                <AppIcon :name="ic" size-class="h-3.5 w-3.5" />
              </button>
            </div>
            <IconPicker
              v-if="showProfileIconPicker"
              :initial-query="activeProfile.name"
              :tint-color="profileIconColor"
              @update:tint-color="applyProfileIconColor($event)"
              @select="updateActiveProfile({ icon: $event })"
              @close="showProfileIconPicker = false"
            />
          </div>
        </div>

        <!-- 2. Obsidian Border Light / Dark / System + Accent Color -->
        <div class="space-y-3 rounded-2xl border border-base-content/10 bg-base-200/35 p-3.5">
          <div class="space-y-1.5">
            <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
              {{ t.drawer.colorMode }}
            </h3>
            <div class="join w-full">
              <button
                v-for="m in colorModes"
                :key="m.id"
                type="button"
                class="btn btn-xs join-item flex-1 gap-1"
                :class="activeProfile.colorMode === m.id ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="updateActiveProfile({ colorMode: m.id })"
              >
                <component :is="m.icon" class="h-3.5 w-3.5" />
                <span>
                  {{
                    m.id === 'system'
                      ? t.drawer.modeSystem
                      : m.id === 'light'
                        ? t.drawer.modeLight
                        : t.drawer.modeDark
                  }}
                </span>
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
                {{ t.drawer.accentColor }}
              </h3>
              <span class="font-mono text-xs opacity-70">{{ activeProfile.accentColor }}</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-for="preset in BORDER_ACCENT_PRESETS"
                :key="preset.hex"
                type="button"
                class="h-6 w-6 rounded-full border-2 transition-transform hover:scale-110"
                :style="{ backgroundColor: preset.hex }"
                :class="
                  activeProfile.accentColor.toLowerCase() === preset.hex.toLowerCase()
                    ? 'border-base-content scale-110'
                    : 'border-transparent'
                "
                :title="preset.name"
                @click="updateActiveProfile({ accentColor: preset.hex })"
              />
              <label
                class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-base-content/25 bg-base-100"
                title="Custom Accent"
              >
                <Palette class="h-3.5 w-3.5 opacity-75" />
                <input
                  :value="activeProfile.accentColor"
                  type="color"
                  class="sr-only"
                  @input="updateActiveProfile({ accentColor: ($event.target as HTMLInputElement).value })"
                />
              </label>
            </div>

            <!-- Wallpaper Dynamic Color Extraction (Material You / Win11 style) -->
            <div
              v-if="activeProfile.bgType === 'image' && activeProfile.bgImage"
              class="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-100/60 px-2.5 py-2"
            >
              <button
                type="button"
                class="btn btn-primary btn-soft btn-xs gap-1 rounded-full"
                :disabled="extractingWallpaper"
                @click="refreshWallpaperPalette(true)"
              >
                <Loader2 v-if="extractingWallpaper" class="h-3 w-3 animate-spin" />
                <Pipette v-else class="h-3 w-3" />
                <span>{{ settings.locale === 'zh' ? '壁纸取色' : 'Pick from Wallpaper' }}</span>
              </button>

              <div v-if="wallpaperPalette.length > 0" class="flex items-center gap-1.5">
                <button
                  v-for="hex in wallpaperPalette"
                  :key="hex"
                  type="button"
                  class="h-5 w-5 rounded-full border-2 transition-transform hover:scale-110"
                  :style="{ backgroundColor: hex }"
                  :class="
                    activeProfile.accentColor.toLowerCase() === hex.toLowerCase()
                      ? 'border-base-content scale-110'
                      : 'border-base-content/20'
                  "
                  :title="hex"
                  @click="updateActiveProfile({ accentColor: hex })"
                />
              </div>
            </div>
          </div>
        </div>
        </div>

        <!-- Level 2: Background & Surface -->
        <div v-else-if="activeSection === 'background'" class="space-y-6">
        <!-- 3. Background Layer (None / Mesh / Color / Wallpaper) -->
        <div class="space-y-2.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.bgType }}
          </h3>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              v-for="bt in bgTypes"
              :key="bt.id"
              type="button"
              class="btn btn-xs justify-start gap-1.5"
              :class="activeProfile.bgType === bt.id ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
              @click="updateActiveProfile({ bgType: bt.id })"
            >
              <Image v-if="bt.id === 'image'" class="h-3 w-3 shrink-0" />
              <Palette v-else-if="bt.id === 'color'" class="h-3 w-3 shrink-0" />
              <Sparkles v-else class="h-3 w-3 shrink-0" />
              <span class="truncate">{{ t.drawer[bt.labelKey] }}</span>
            </button>
          </div>

          <!-- Mesh Presets -->
          <div
            v-if="activeProfile.bgType === 'mesh'"
            class="flex flex-wrap gap-1.5 rounded-xl bg-base-200/50 p-2.5"
          >
            <button
              v-for="mp in meshPresets"
              :key="mp"
              type="button"
              class="btn btn-xs"
              :class="activeProfile.bgMeshPreset === mp ? 'btn-secondary' : 'btn-ghost bg-base-100/70'"
              @click="updateActiveProfile({ bgMeshPreset: mp })"
            >
              {{ t.meshNames[mp] }}
            </button>
          </div>

          <!-- Custom Color / Gradient Controls -->
          <div
            v-else-if="activeProfile.bgType === 'color'"
            class="space-y-2 rounded-xl bg-base-200/55 p-3 text-xs"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="opacity-75">{{ t.surface.primaryColor }}</span>
              <div class="flex items-center gap-2">
                <input
                  :value="activeProfile.bgColor"
                  type="color"
                  class="h-7 w-10 cursor-pointer rounded border border-base-content/15 bg-transparent"
                  @input="updateActiveProfile({ bgColor: ($event.target as HTMLInputElement).value })"
                />
                <span class="font-mono opacity-75">{{ activeProfile.bgColor }}</span>
              </div>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="opacity-75">{{ t.surface.gradientColor }}</span>
              <div class="flex items-center gap-1.5">
                <input
                  :value="activeProfile.bgColor2 || activeProfile.bgColor"
                  type="color"
                  class="h-7 w-10 cursor-pointer rounded border border-base-content/15 bg-transparent"
                  @input="updateActiveProfile({ bgColor2: ($event.target as HTMLInputElement).value })"
                />
                <button
                  v-if="activeProfile.bgColor2"
                  type="button"
                  class="btn btn-ghost btn-xs"
                  @click="updateActiveProfile({ bgColor2: '' })"
                >
                  {{ t.surface.clearGradient }}
                </button>
              </div>
            </div>
          </div>

          <!-- Custom Wallpaper Controls -->
          <div
            v-else-if="activeProfile.bgType === 'image'"
            class="space-y-2.5 rounded-xl bg-base-200/55 p-3"
          >
            <div class="flex items-center gap-2">
              <label class="btn btn-primary btn-xs flex-1 gap-1.5">
                <Upload class="h-3.5 w-3.5" />
                <span>{{ t.surface.uploadImage }}</span>
                <input type="file" accept="image/*" class="hidden" @change="handleWallpaperUpload" />
              </label>
              <button
                v-if="activeProfile.bgImage"
                type="button"
                class="btn btn-ghost btn-xs"
                @click="updateActiveProfile({ bgImage: '' })"
              >
                {{ t.surface.clearImage }}
              </button>
            </div>

            <input
              :value="activeProfile.bgImage"
              type="text"
              class="input input-bordered input-xs w-full"
              :placeholder="t.surface.imageUrl"
              @input="updateActiveProfile({ bgImage: ($event.target as HTMLInputElement).value })"
            />

            <div class="space-y-1 text-xs">
              <div class="flex justify-between">
                <span class="opacity-70">{{ t.surface.bgBlur }}</span>
                <span class="font-mono">{{ activeProfile.bgBlur }}px</span>
              </div>
              <input
                :value="activeProfile.bgBlur"
                type="range"
                min="0"
                max="24"
                step="1"
                class="range range-primary range-xs w-full"
                @input="updateActiveProfile({ bgBlur: Number(($event.target as HTMLInputElement).value) })"
              />
            </div>

            <div class="space-y-1 text-xs">
              <div class="flex justify-between">
                <span class="opacity-70">{{ t.surface.bgDim }}</span>
                <span class="font-mono">{{ activeProfile.bgDim }}%</span>
              </div>
              <input
                :value="activeProfile.bgDim"
                type="range"
                min="0"
                max="75"
                step="5"
                class="range range-primary range-xs w-full"
                @input="updateActiveProfile({ bgDim: Number(($event.target as HTMLInputElement).value) })"
              />
            </div>
          </div>
        </div>

        <!-- 4. Surface Material (Glass / Solid / Minimal / Neon) -->
        <div class="space-y-2.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.surface.title }}
          </h3>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              v-for="style in surfaceOptions"
              :key="style"
              type="button"
              class="btn btn-xs"
              :class="activeProfile.surfaceStyle === style ? 'btn-secondary' : 'btn-ghost bg-base-200/70'"
              @click="updateActiveProfile({ surfaceStyle: style })"
            >
              {{ t.surface[style] }}
            </button>
          </div>
          <div
            v-if="activeProfile.surfaceStyle === 'glass' || activeProfile.surfaceStyle === 'neon'"
            class="space-y-1 rounded-xl bg-base-200/50 px-3 py-2 text-xs"
          >
            <div class="flex justify-between">
              <span class="opacity-70">{{ t.surface.opacity }}</span>
              <span class="font-mono">{{ activeProfile.surfaceOpacity }}%</span>
            </div>
            <input
              :value="activeProfile.surfaceOpacity"
              type="range"
              min="30"
              max="100"
              step="2"
              class="range range-secondary range-xs w-full"
              @input="updateActiveProfile({ surfaceOpacity: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>
        </div>
        </div>

        <!-- Level 2: Views & Grid Layout -->
        <div v-else-if="activeSection === 'layout'" class="space-y-6">
        <!-- 5. Default View Settings (Category View × Site View) -->
        <div class="space-y-2.5 rounded-xl bg-base-200/50 p-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 font-semibold uppercase tracking-wider opacity-75">
              <Pin class="h-3.5 w-3.5 text-primary" />
              {{ settings.locale === 'zh' ? '默认视图设置' : 'Default View' }}
            </span>
            <button
              type="button"
              class="btn btn-primary btn-soft btn-xs h-6 min-h-0"
              @click="setDefaultViewCombo(settings.defaultCategoryViewMode, settings.defaultViewMode, true)"
            >
              {{ settings.locale === 'zh' ? '立即应用' : 'Apply Now' }}
            </button>
          </div>

          <div class="space-y-1">
            <div class="text-xs opacity-70">{{ t.views.categoryLabel }}</div>
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="cv in ([
                  { id: 'icon', icon: Folder },
                  { id: 'tile', icon: Table2 },
                  { id: 'list', icon: LayoutList },
                ] as Array<{ id: CategoryViewMode; icon: typeof Folder }>)"
                :key="cv.id"
                type="button"
                :disabled="!isViewComboAllowed(cv.id, settings.defaultViewMode)"
                :title="getViewComboBlockedReason(cv.id, settings.defaultViewMode, settings.locale, 'category') || t.views.categoryModes[cv.id]"
                class="btn btn-xs gap-1"
                :class="
                  settings.defaultCategoryViewMode === cv.id
                    ? 'btn-primary'
                    : !isViewComboAllowed(cv.id, settings.defaultViewMode)
                      ? 'btn-ghost opacity-35 cursor-not-allowed'
                      : 'btn-ghost bg-base-100/70'
                "
                @click="setDefaultViewCombo(cv.id, settings.defaultViewMode, true)"
              >
                <component :is="!isViewComboAllowed(cv.id, settings.defaultViewMode) ? Lock : cv.icon" class="h-3 w-3" />
                <span>{{ t.views.categoryModes[cv.id] }}</span>
              </button>
            </div>
          </div>

          <div class="space-y-1">
            <div class="text-xs opacity-70">{{ t.views.siteLabel }}</div>
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="sv in ([
                  { id: 'tile', icon: LayoutGrid },
                  { id: 'icon', icon: Grid2x2 },
                  { id: 'list', icon: LayoutList },
                ] as Array<{ id: ViewMode; icon: typeof LayoutGrid }>)"
                :key="sv.id"
                type="button"
                :disabled="!isViewComboAllowed(settings.defaultCategoryViewMode, sv.id)"
                :title="getViewComboBlockedReason(settings.defaultCategoryViewMode, sv.id, settings.locale, 'site') || t.views[sv.id]"
                class="btn btn-xs gap-1"
                :class="
                  settings.defaultViewMode === sv.id
                    ? 'btn-primary'
                    : !isViewComboAllowed(settings.defaultCategoryViewMode, sv.id)
                      ? 'btn-ghost opacity-35 cursor-not-allowed'
                      : 'btn-ghost bg-base-100/70'
                "
                @click="setDefaultViewCombo(settings.defaultCategoryViewMode, sv.id, true)"
              >
                <component :is="!isViewComboAllowed(settings.defaultCategoryViewMode, sv.id) ? Lock : sv.icon" class="h-3 w-3" />
                <span>{{ t.views[sv.id] }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- 5.5 Grid Columns & Multi-Row Tile Height Controls -->
        <div class="space-y-3 rounded-xl bg-base-200/50 p-3 text-xs">
          <div class="font-semibold uppercase tracking-wider opacity-75">
            {{ settings.locale === 'zh' ? '每行卡片数与多行磁贴高度' : 'Grid Columns & Tile Height' }}
          </div>

          <!-- Top Widgets Row Columns -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="font-medium opacity-80">
                {{ settings.locale === 'zh' ? '上方组件每行卡片（桌面 2–5）' : 'Top Widgets / Row (PC 2–5)' }}
              </span>
              <span class="font-mono text-primary font-semibold">{{ settings.topRowColsDesktop }}</span>
            </div>
            <div class="grid grid-cols-4 gap-1">
              <button
                v-for="n in [2, 3, 4, 5]"
                :key="`top-pc-${n}`"
                type="button"
                class="btn btn-xs"
                :class="settings.topRowColsDesktop === n ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="settings.topRowColsDesktop = n"
              >
                {{ n }}
              </button>
            </div>
            <div class="flex items-center justify-between gap-2 pt-0.5">
              <span class="opacity-70">{{ settings.locale === 'zh' ? '手机端每行（1–2）' : 'Mobile / Row (1–2)' }}</span>
              <div class="grid grid-cols-2 gap-1 w-24">
                <button
                  v-for="n in [1, 2]"
                  :key="`top-mob-${n}`"
                  type="button"
                  class="btn btn-xs"
                  :class="settings.topRowColsMobile === n ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                  @click="settings.topRowColsMobile = n"
                >
                  {{ n }}
                </button>
              </div>
            </div>
          </div>

          <div class="divider my-0.5" />

          <!-- Bottom Navigation Grid Columns -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="font-medium opacity-80">
                {{ settings.locale === 'zh' ? '下方导航每行卡片（桌面 2–5）' : 'Nav Cards / Row (PC 2–5)' }}
              </span>
              <span class="font-mono text-primary font-semibold">{{ settings.navGridColsDesktop }}</span>
            </div>
            <div class="grid grid-cols-4 gap-1">
              <button
                v-for="n in [2, 3, 4, 5]"
                :key="`nav-pc-${n}`"
                type="button"
                class="btn btn-xs"
                :class="settings.navGridColsDesktop === n ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="settings.navGridColsDesktop = n"
              >
                {{ n }}
              </button>
            </div>
            <div class="flex items-center justify-between gap-2 pt-0.5">
              <span class="opacity-70">{{ settings.locale === 'zh' ? '手机端每行（1–2）' : 'Mobile / Row (1–2)' }}</span>
              <div class="grid grid-cols-2 gap-1 w-24">
                <button
                  v-for="n in [1, 2]"
                  :key="`nav-mob-${n}`"
                  type="button"
                  class="btn btn-xs"
                  :class="settings.navGridColsMobile === n ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                  @click="settings.navGridColsMobile = n"
                >
                  {{ n }}
                </button>
              </div>
            </div>
            <div class="flex items-center justify-between gap-2 pt-1">
              <div class="flex items-center gap-1">
                <span class="opacity-75">{{ settings.locale === 'zh' ? '类内图标每行个数' : 'Icons / Row' }}</span>
                <button
                  v-if="settings.navIconCols > 0"
                  type="button"
                  class="badge badge-primary badge-soft badge-xs cursor-pointer"
                  @click="settings.navIconCols = 0"
                >
                  {{ settings.locale === 'zh' ? '自动' : 'Auto' }}
                </button>
                <span v-else class="badge badge-ghost badge-xs">
                  {{ settings.locale === 'zh' ? '按宽自动' : 'Auto' }}
                </span>
              </div>
              <div class="flex items-center gap-1 tabular-nums">
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                  @click="settings.navIconCols = Math.max(2, (settings.navIconCols || 6) - 1)"
                >
                  -
                </button>
                <span class="w-6 text-center font-semibold">
                  {{ settings.navIconCols > 0 ? settings.navIconCols : '-' }}
                </span>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                  @click="settings.navIconCols = Math.min(12, (settings.navIconCols || 4) + 1)"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div class="divider my-0.5" />

          <!-- Multi-Row Category Tile Height Mode -->
          <div class="space-y-2">
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <div>
                <div class="font-medium">
                  {{ settings.locale === 'zh' ? '多行磁贴每行等高' : 'Uniform Tile Row Height' }}
                </div>
                <div class="text-xs opacity-65">
                  {{
                    settings.categoryTileUniformHeight
                      ? settings.locale === 'zh'
                        ? '已开启：固定高度，条目超出时卡片内翻页'
                        : 'ON: Fixed height with in-card pagination'
                      : settings.locale === 'zh'
                        ? '已关闭：瀑布流按条目灵活分配高度'
                        : 'OFF: Flexible masonry height by content'
                  }}
                </div>
              </div>
              <input
                v-model="settings.categoryTileUniformHeight"
                type="checkbox"
                class="toggle toggle-primary toggle-xs"
              />
            </label>

            <div v-if="settings.categoryTileUniformHeight" class="space-y-1">
              <div class="flex items-center justify-between">
                <span class="opacity-75">{{ settings.locale === 'zh' ? '固定卡片高度' : 'Fixed Card Height' }}</span>
                <span class="font-mono text-primary font-semibold">{{ settings.categoryTileFixedHeight }}px</span>
              </div>
              <input
                v-model.number="settings.categoryTileFixedHeight"
                type="range"
                min="160"
                max="560"
                step="10"
                class="range range-primary range-xs w-full"
              />
            </div>
          </div>
        </div>
        </div>

        <!-- Level 2: Scale, Icons & Fonts -->
        <div v-else-if="activeSection === 'typography'" class="space-y-6">
        <!-- 6. UI Scale, Base Font Size & Site Icon Size -->
        <div class="space-y-3 rounded-xl bg-base-200/50 p-3 text-xs">
          <!-- UI Scale -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="font-semibold uppercase tracking-wider opacity-70">{{ t.drawer.uiScale }}</span>
              <span class="font-mono font-semibold text-primary">{{ settings.uiScale }}%</span>
            </div>
            <input
              v-model.number="settings.uiScale"
              type="range"
              min="80"
              max="180"
              step="5"
              class="range range-primary range-xs w-full"
            />
            <div class="flex items-center justify-between gap-1 pt-0.5">
              <button
                v-for="preset in [100, 120, 140, 160]"
                :key="preset"
                type="button"
                class="btn btn-xs flex-1"
                :class="settings.uiScale === preset ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="settings.uiScale = preset"
              >
                {{ preset }}%
              </button>
            </div>
          </div>

          <div class="divider my-0.5" />

          <!-- Base Font Size -->
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <span class="font-medium opacity-80">{{ t.drawer.fontSize }}</span>
              <span class="font-mono text-primary">{{ settings.fontSize }}px</span>
            </div>
            <input
              v-model.number="settings.fontSize"
              type="range"
              min="12"
              max="22"
              step="1"
              class="range range-secondary range-xs w-full"
            />
          </div>

          <!-- Site Icon Size -->
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <span class="font-medium opacity-80">{{ t.drawer.iconSize }}</span>
              <span class="font-mono text-primary">{{ settings.iconSize }}px</span>
            </div>
            <input
              v-model.number="settings.iconSize"
              type="range"
              min="16"
              max="56"
              step="2"
              class="range range-accent range-xs w-full"
            />
          </div>

          <!-- Favicon Box Style (Remove Black/White Background Frame) -->
          <div class="space-y-1.5 pt-1 border-t border-base-content/10">
            <span class="font-medium opacity-80">
              {{ settings.locale === 'zh' ? '站点图标底框样式' : 'Favicon Frame Style' }}
            </span>
            <div class="join w-full">
              <button
                type="button"
                class="btn btn-xs join-item flex-1"
                :class="settings.iconBoxStyle === 'frameless' ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="settings.iconBoxStyle = 'frameless'"
              >
                {{ settings.locale === 'zh' ? '透明去框' : 'Frameless' }}
              </button>
              <button
                type="button"
                class="btn btn-xs join-item flex-1"
                :class="settings.iconBoxStyle === 'card' ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="settings.iconBoxStyle = 'card'"
              >
                {{ settings.locale === 'zh' ? '默认底框' : 'Card Box' }}
              </button>
              <button
                type="button"
                class="btn btn-xs join-item flex-1"
                :class="settings.iconBoxStyle === 'light-pad' ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="settings.iconBoxStyle = 'light-pad'"
              >
                {{ settings.locale === 'zh' ? '浅色柔底' : 'Light Pad' }}
              </button>
            </div>
          </div>
        </div>

        <!-- 6. Typography: Separate Latin & CJK Fonts + Cloud Font Upload -->
        <div class="space-y-2.5">
          <h3 class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-65">
            <Type class="h-3.5 w-3.5" />
            {{ t.drawer.fontsTitle }}
          </h3>

          <div class="space-y-3 rounded-xl bg-base-200/50 p-3 text-xs">
            <!-- Latin Font -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium opacity-80">{{ t.drawer.latinFont }}</span>
                <label class="btn btn-primary btn-soft btn-xs gap-1">
                  <Loader2 v-if="uploadingFont === 'latin'" class="h-3 w-3 animate-spin" />
                  <Upload v-else class="h-3 w-3" />
                  <span>{{ uploadingFont === 'latin' ? t.drawer.uploadingFont : t.drawer.uploadLatin }}</span>
                  <input
                    type="file"
                    accept=".woff2,.woff,.ttf,.otf"
                    class="hidden"
                    :disabled="uploadingFont !== null"
                    @change="handleFontUpload($event, 'latin')"
                  />
                </label>
              </div>
              <select
                :value="settings.fonts.latinUrl ? '__cloud__' : settings.fonts.latinFamily"
                class="select select-bordered select-xs w-full"
                @change="selectLatinPreset(($event.target as HTMLSelectElement).value)"
              >
                <option v-if="settings.fonts.latinUrl" value="__cloud__">
                  [Cloud] {{ settings.fonts.latinFamily || 'Cloud Latin Font' }}
                </option>
                <option v-for="p in LATIN_FONT_PRESETS" :key="p.id" :value="p.id">
                  {{ p.label }}
                </option>
              </select>
              <input
                :value="settings.fonts.latinFamily"
                type="text"
                class="input input-bordered input-xs w-full"
                :placeholder="t.drawer.customFontFamily"
                @input="
                  settings.fonts.latinFamily = ($event.target as HTMLInputElement).value;
                  settings.fonts.latinUrl = ''
                "
              />
            </div>

            <div class="divider my-0.5" />

            <!-- CJK Font -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium opacity-80">{{ t.drawer.cjkFont }}</span>
                <label class="btn btn-secondary btn-soft btn-xs gap-1">
                  <Loader2 v-if="uploadingFont === 'cjk'" class="h-3 w-3 animate-spin" />
                  <Upload v-else class="h-3 w-3" />
                  <span>{{ uploadingFont === 'cjk' ? t.drawer.uploadingFont : t.drawer.uploadCjk }}</span>
                  <input
                    type="file"
                    accept=".woff2,.woff,.ttf,.otf"
                    class="hidden"
                    :disabled="uploadingFont !== null"
                    @change="handleFontUpload($event, 'cjk')"
                  />
                </label>
              </div>
              <select
                :value="settings.fonts.cjkUrl ? '__cloud__' : settings.fonts.cjkFamily"
                class="select select-bordered select-xs w-full"
                @change="selectCjkPreset(($event.target as HTMLSelectElement).value)"
              >
                <option v-if="settings.fonts.cjkUrl" value="__cloud__">
                  [Cloud] {{ settings.fonts.cjkFamily || 'Cloud CJK Font' }}
                </option>
                <option v-for="p in CJK_FONT_PRESETS" :key="p.id" :value="p.id">
                  {{ p.label }}
                </option>
              </select>
              <input
                :value="settings.fonts.cjkFamily"
                type="text"
                class="input input-bordered input-xs w-full"
                :placeholder="t.drawer.customFontFamily"
                @input="
                  settings.fonts.cjkFamily = ($event.target as HTMLInputElement).value;
                  settings.fonts.cjkUrl = ''
                "
              />
            </div>

            <!-- Uploaded Cloud Fonts List -->
            <div v-if="cloudFonts.length > 0" class="space-y-1.5 border-t border-base-content/10 pt-2">
              <div class="text-xs font-semibold opacity-65">{{ t.drawer.cloudFonts }}</div>
              <div
                v-for="f in cloudFonts"
                :key="f.id"
                class="flex items-center justify-between gap-1.5 rounded-lg bg-base-100/75 px-2 py-1.5"
              >
                <div class="min-w-0 flex-1">
                  <div class="truncate font-medium">{{ f.name }}</div>
                  <div class="text-xs opacity-60">{{ formatBytes(f.size) }}</div>
                </div>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs px-1.5 text-xs"
                  @click="applyCloudFont(f, 'latin')"
                >
                  {{ t.drawer.applyLatin }}
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs px-1.5 text-xs"
                  @click="applyCloudFont(f, 'cjk')"
                >
                  {{ t.drawer.applyCjk }}
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-square text-error"
                  @click="deleteCloudFont(f.id)"
                >
                  <Trash2 class="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
        </div>

        <!-- Level 2: Homepage Modules & Top Navbar Buttons -->
        <div v-else-if="activeSection === 'modules'" class="space-y-6">
        <!-- Top Navbar Action Pill Buttons Visibility -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
              {{ settings.locale === 'zh' ? '顶栏快捷按钮显隐' : 'Top Bar Action Buttons' }}
            </h3>
            <span class="text-xs opacity-55">
              {{ settings.locale === 'zh' ? '设置按钮常驻' : 'Settings always on' }}
            </span>
          </div>
          <div class="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-base-200/50 p-3 text-xs">
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <Plus class="h-3.5 w-3.5 shrink-0 text-primary" />
                <span class="truncate">{{ t.addSite }}</span>
              </span>
              <input v-model="settings.navbarButtons.addSite" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <FolderPlus class="h-3.5 w-3.5 shrink-0 text-primary" />
                <span class="truncate">{{ t.addCategory }}</span>
              </span>
              <input v-model="settings.navbarButtons.addCategory" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <Cloud class="h-3.5 w-3.5 shrink-0 text-info" />
                <span class="truncate">{{ settings.locale === 'zh' ? '云同步 / 批量' : 'Cloud Sync' }}</span>
              </span>
              <input v-model="settings.navbarButtons.cloudSync" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <Wrench class="h-3.5 w-3.5 shrink-0 text-secondary" />
                <span class="truncate">{{ t.tools.button }}</span>
              </span>
              <input v-model="settings.navbarButtons.tools" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <Languages class="h-3.5 w-3.5 shrink-0 text-accent" />
                <span class="truncate">{{ settings.locale === 'zh' ? '切换语言' : 'Language' }}</span>
              </span>
              <input v-model="settings.navbarButtons.language" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <Moon class="h-3.5 w-3.5 shrink-0 text-warning" />
                <span class="truncate">{{ settings.locale === 'zh' ? '深浅色切换' : 'Color Mode' }}</span>
              </span>
              <input v-model="settings.navbarButtons.colorMode" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <SquareMousePointer class="h-3.5 w-3.5 shrink-0 text-primary" />
                <span class="truncate">{{ settings.locale === 'zh' ? '自定义模式' : 'DIY Mode' }}</span>
              </span>
              <input v-model="settings.navbarButtons.diyMode" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label v-if="!isExtensionRuntime" class="flex cursor-pointer items-center justify-between gap-2">
              <span class="flex min-w-0 items-center gap-1.5">
                <Puzzle class="h-3.5 w-3.5 shrink-0 text-success" />
                <span class="truncate">{{ settings.locale === 'zh' ? '安装扩展' : 'Install Ext' }}</span>
              </span>
              <input v-model="settings.navbarButtons.installExt" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
          </div>
        </div>

        <!-- 6. Homepage Sections Toggles -->
        <div class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.sections }}
          </h3>
          <div class="space-y-2 rounded-xl bg-base-200/50 p-3">
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Clock class="h-4 w-4 shrink-0 text-primary" />
                <span class="truncate">{{ t.sections.clockCalendar }}</span>
              </span>
              <input v-model="settings.showClockCalendar" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <LayoutDashboard class="h-4 w-4 shrink-0 text-secondary" />
                <span class="truncate">{{ t.sections.boardCard }}</span>
              </span>
              <input v-model="settings.showBoardCard" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Compass class="h-4 w-4 shrink-0 text-info" />
                <span class="truncate">{{ t.sections.browserShortcuts }}</span>
              </span>
              <input v-model="settings.showBrowserShortcuts" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>

            <!-- Individual Browser Shortcut Toggles & Protocol -->
            <div
              v-if="settings.showBrowserShortcuts"
              class="space-y-2 rounded-lg bg-base-100/60 p-2.5 text-xs"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="opacity-70">{{ t.sections.browserScheme }}</span>
                <select v-model="settings.browserScheme" class="select select-bordered select-xs w-24">
                  <option value="auto">Auto</option>
                  <option value="chrome">chrome://</option>
                  <option value="brave">brave://</option>
                  <option value="edge">edge://</option>
                </select>
              </div>
              <div class="grid grid-cols-2 gap-1.5 pt-0.5">
                <label
                  v-for="key in (['bookmarks', 'history', 'downloads', 'extensions', 'settings', 'passwords', 'devtools'] as const)"
                  :key="key"
                  class="flex cursor-pointer items-center gap-1.5"
                >
                  <input
                    v-model="settings.browserShortcuts[key]"
                    type="checkbox"
                    class="checkbox checkbox-primary checkbox-xs shrink-0"
                  />
                  <component :is="BROWSER_SHORTCUT_ICONS[key]" class="h-3.5 w-3.5 shrink-0 text-primary/80" />
                  <span class="truncate">{{ t.sections.browserItems[key] }}</span>
                </label>
              </div>
            </div>

            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Tag class="h-4 w-4 shrink-0 opacity-75" />
                <span class="truncate">{{ t.sections.floatingIconLabels }}</span>
              </span>
              <input v-model="settings.floatingIconLabels" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <div class="divider my-0.5" />
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Pin class="h-4 w-4 shrink-0 text-primary" />
                <span class="truncate">{{ t.sections.pinned }}</span>
              </span>
              <input v-model="settings.showPinned" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Clock class="h-4 w-4 shrink-0 text-secondary" />
                <span class="truncate">{{ t.sections.recent }}</span>
              </span>
              <input v-model="settings.showRecent" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Flame class="h-4 w-4 shrink-0 text-accent" />
                <span class="truncate">{{ t.sections.frequent }}</span>
              </span>
              <input v-model="settings.showFrequent" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Dices class="h-4 w-4 shrink-0 text-primary" />
                <span class="truncate">{{ settings.locale === 'zh' ? '随机推荐（访问越少越优先）' : 'Random Picks (favours unvisited)' }}</span>
              </span>
              <input v-model="settings.showRandom" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label
              v-if="settings.showFrequent && settings.showRecent"
              class="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-base-100/60 px-2.5 py-1.5 text-xs"
            >
              <span class="flex min-w-0 items-center gap-1.5">
                <Layers class="h-3.5 w-3.5 shrink-0 text-primary" />
                <span class="truncate">{{ settings.locale === 'zh' ? '合并最常与最近访问为单卡（翻页切换）' : 'Stack Frequent & Recent into 1 card' }}</span>
              </span>
              <input
                v-model="settings.mergeFrequentRecentCard"
                type="checkbox"
                class="toggle toggle-primary toggle-xs shrink-0"
              />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Sparkles class="h-4 w-4 shrink-0 text-warning" />
                <span class="truncate">{{ t.directAI }}</span>
              </span>
              <input v-model="settings.showAIBar" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2 text-sm">
              <span class="flex min-w-0 items-center gap-2">
                <Search class="h-4 w-4 shrink-0 text-secondary" />
                <span class="truncate">{{ t.pureSearch }}</span>
              </span>
              <input v-model="settings.pureSearchMode" type="checkbox" class="toggle toggle-secondary toggle-xs shrink-0" />
            </label>

            <div class="divider my-0.5" />

            <div class="grid grid-cols-2 gap-2 pt-0.5 text-xs">
              <label class="space-y-1">
                <span class="block opacity-70 truncate">{{ t.sections.frequentLimit }}</span>
                <input
                  v-model.number="settings.frequentLimit"
                  type="number"
                  min="0"
                  max="200"
                  class="input input-bordered input-xs w-full"
                />
              </label>
              <label class="space-y-1">
                <span class="block opacity-70 truncate">{{ t.sections.recentLimit }}</span>
                <input
                  v-model.number="settings.recentLimit"
                  type="number"
                  min="0"
                  max="200"
                  class="input input-bordered input-xs w-full"
                />
              </label>
            </div>

            <label class="flex items-center justify-between gap-2 pt-1 text-xs">
              <span class="opacity-75">{{ t.sections.cardPageSize }}</span>
              <select
                v-model.number="settings.quickCardPageSize"
                class="select select-bordered select-xs w-24"
              >
                <option :value="0">{{ settings.locale === 'zh' ? '自动' : 'Auto' }}</option>
                <option :value="4">4</option>
                <option :value="6">6</option>
                <option :value="8">8</option>
                <option :value="10">10</option>
                <option :value="12">12</option>
                <option
                  v-if="
                    settings.quickCardPageSize > 0 &&
                    ![4, 6, 8, 10, 12].includes(settings.quickCardPageSize)
                  "
                  :value="settings.quickCardPageSize"
                >
                  {{ settings.quickCardPageSize }}
                </option>
              </select>
            </label>
          </div>
        </div>
        </div>

        <!-- Level 2: Search Engines & AI API -->
        <div v-else-if="activeSection === 'searchAi'" class="space-y-6">
        <!-- 6. Search Engines Manager -->
        <div class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.searchEngines }}
          </h3>
          <div class="space-y-1.5 rounded-xl bg-base-200/50 p-3">
            <div
              v-for="eng in searchEngines"
              :key="eng.id"
              class="flex items-center justify-between gap-2 text-sm"
            >
              <label class="flex flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  class="checkbox checkbox-primary checkbox-xs"
                  :checked="eng.enabled"
                  @change="toggleSearchEngine(eng.id)"
                />
                <span class="truncate">{{ eng.name }}</span>
              </label>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-square text-error opacity-65 hover:opacity-100"
                @click="removeSearchEngine(eng.id)"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>

            <div class="divider my-1.5" />

            <form class="space-y-2" @submit.prevent="handleAddEngine">
              <input
                v-model="newEngine.name"
                type="text"
                class="input input-bordered input-xs w-full"
                :placeholder="t.drawer.engineName"
              />
              <div class="join w-full">
                <input
                  v-model="newEngine.urlTemplate"
                  type="text"
                  class="input input-bordered input-xs join-item flex-1"
                  placeholder="https://example.com/?q={q}"
                />
                <button type="submit" class="btn btn-primary btn-xs join-item">
                  <Plus class="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>

        <!-- 7. AI API Configuration (OpenAI-Compatible) -->
        <div class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.aiConfig }}
          </h3>
          <div class="space-y-2 rounded-xl bg-base-200/50 p-3">
            <div class="flex flex-wrap gap-1">
              <button
                v-for="p in AI_PRESETS"
                :key="p.name"
                type="button"
                class="btn btn-xs"
                :class="aiConfig.endpoint === p.endpoint ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="aiConfig.endpoint = p.endpoint; aiConfig.model = p.model"
              >
                {{ p.name }}
              </button>
            </div>
            <input
              v-model="aiConfig.endpoint"
              type="text"
              class="input input-bordered input-xs w-full font-mono"
              :placeholder="t.drawer.aiEndpoint"
            />
            <div class="grid grid-cols-2 gap-1.5">
              <input
                v-model="aiConfig.model"
                type="text"
                class="input input-bordered input-xs w-full font-mono"
                :placeholder="t.drawer.aiModel"
              />
              <input
                v-model="aiConfig.apiKey"
                type="password"
                class="input input-bordered input-xs w-full font-mono"
                :placeholder="t.drawer.aiKey"
              />
            </div>
          </div>
        </div>
        </div>

        <!-- Level 2: General, Extension & Reset -->
        <div v-else-if="activeSection === 'general'" class="space-y-6">
        <!-- 8. Mobile List Mode & Language -->
        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
              {{ t.drawer.mobileMode }}
            </h3>
            <select v-model="settings.mobileListMode" class="select select-bordered select-xs w-full">
              <option value="compact">{{ t.drawer.mobileCompact }}</option>
              <option value="scroll">{{ t.drawer.mobileScroll }}</option>
            </select>
          </div>

          <div class="space-y-1.5">
            <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
              {{ t.drawer.language }}
            </h3>
            <select v-model="settings.locale" class="select select-bordered select-xs w-full">
              <option value="zh">简体中文</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <!-- 9. Startup & Reset -->
        <div class="space-y-2 pt-2 border-t border-base-content/10">
          <button
            v-if="!isExtensionRuntime"
            type="button"
            class="btn btn-primary btn-soft btn-sm w-full justify-start gap-2"
            @click="emit('close'); emit('open-install-ext')"
          >
            <Puzzle class="h-4 w-4" />
            {{ settings.locale === 'zh' ? '安装浏览器扩展（自动同步设置）' : 'Install Browser Extension (Auto-Sync)' }}
          </button>

          <button
            type="button"
            class="btn btn-outline btn-sm w-full justify-start gap-2"
            @click="emit('close'); emit('open-startup')"
          >
            <Sparkles class="h-4 w-4" />
            {{ t.drawer.showStartupNow }}
          </button>

          <button
            type="button"
            class="btn btn-error btn-soft btn-sm w-full justify-start gap-2"
            @click="resetToDefaults"
          >
            <RotateCcw class="h-4 w-4" />
            {{ t.drawer.resetAll }}
          </button>
        </div>
        </div>
      </div>
    </aside>
  </div>
</template>
