<script setup lang="ts">
import { Image, Palette, Plus, RotateCcw, Sparkles, Trash2, Upload, X } from 'lucide-vue-next'
import { reactive } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { DAISY_THEMES } from '../data/defaults'
import type { AmbientScene, SurfaceStyle } from '../types/navigation'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'open-startup'): void
}>()

const {
  settings,
  searchEngines,
  t,
  toggleSearchEngine,
  addSearchEngine,
  removeSearchEngine,
  setAmbientScene,
  resetToDefaults,
} = useNavigationStore()

const ambientOptions: AmbientScene[] = [
  'none',
  'aurora',
  'midnight',
  'sunset',
  'ocean',
  'forest',
  'custom-image',
  'custom-color',
]

const surfaceOptions: SurfaceStyle[] = ['glass', 'solid', 'minimal', 'neon']

function handleWallpaperUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    const img = new window.Image()
    img.onload = () => {
      // Compress/resize to fit comfortably inside localStorage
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
      settings.value.customBgImage = canvas.toDataURL('image/webp', 0.82)
      settings.value.ambientScene = 'custom-image'
    }
    img.src = String(reader.result || '')
  }
  reader.readAsDataURL(file)
}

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
</script>

<template>
  <div class="drawer drawer-end z-40">
    <input
      id="settings-drawer-toggle"
      type="checkbox"
      class="drawer-toggle"
      :checked="open"
      @change="emit('close')"
    />
    <div class="drawer-side">
      <label
        for="settings-drawer-toggle"
        aria-label="close sidebar"
        class="drawer-overlay"
        @click="emit('close')"
      />

      <aside
        class="min-h-full w-80 sm:w-96 border-l border-base-content/10 bg-base-100 p-5 text-base-content shadow-2xl space-y-6"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-bold">{{ t.settings }}</h2>
          <button type="button" class="btn btn-ghost btn-sm btn-circle" @click="emit('close')">
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- DaisyUI Theme Swatches -->
        <div class="space-y-2.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.theme }}
          </h3>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="th in DAISY_THEMES"
              :key="th.id"
              type="button"
              :data-theme="th.id"
              class="flex items-center justify-between rounded-lg border px-2 py-1.5 text-xs font-medium transition-all"
              :class="
                settings.theme === th.id
                  ? 'border-primary ring-2 ring-primary/40'
                  : 'border-base-content/15 hover:border-base-content/35'
              "
              @click="settings.theme = th.id"
            >
              <span class="truncate">{{ th.label }}</span>
              <span class="flex gap-0.5 shrink-0">
                <span class="h-2.5 w-1.5 rounded-full bg-primary" />
                <span class="h-2.5 w-1.5 rounded-full bg-secondary" />
                <span class="h-2.5 w-1.5 rounded-full bg-accent" />
              </span>
            </button>
          </div>
        </div>

        <!-- Ambient Scene Picker -->
        <div class="space-y-2.5">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.ambient }}
          </h3>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              v-for="scene in ambientOptions"
              :key="scene"
              type="button"
              class="btn btn-xs justify-start gap-1.5"
              :class="settings.ambientScene === scene ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
              @click="setAmbientScene(scene)"
            >
              <Image v-if="scene === 'custom-image'" class="h-3 w-3 shrink-0" />
              <Palette v-else-if="scene === 'custom-color'" class="h-3 w-3 shrink-0" />
              <Sparkles v-else class="h-3 w-3 shrink-0" />
              <span class="truncate">{{ t.ambientNames[scene] }}</span>
            </button>
          </div>

          <!-- Custom Wallpaper Controls -->
          <div
            v-if="settings.ambientScene === 'custom-image'"
            class="space-y-2.5 rounded-xl bg-base-200/55 p-3"
          >
            <div class="flex items-center gap-2">
              <label class="btn btn-primary btn-xs flex-1 gap-1.5">
                <Upload class="h-3.5 w-3.5" />
                <span>{{ t.surface.uploadImage }}</span>
                <input
                  type="file"
                  accept="image/*"
                  class="hidden"
                  @change="handleWallpaperUpload"
                />
              </label>
              <button
                v-if="settings.customBgImage"
                type="button"
                class="btn btn-ghost btn-xs"
                @click="settings.customBgImage = ''"
              >
                {{ t.surface.clearImage }}
              </button>
            </div>

            <input
              v-model="settings.customBgImage"
              type="text"
              class="input input-bordered input-xs w-full"
              :placeholder="t.surface.imageUrl"
            />

            <div class="space-y-1.5 text-xs">
              <div class="flex justify-between">
                <span class="opacity-70">{{ t.surface.bgBlur }}</span>
                <span class="font-mono">{{ settings.customBgBlur }}px</span>
              </div>
              <input
                v-model.number="settings.customBgBlur"
                type="range"
                min="0"
                max="24"
                step="1"
                class="range range-primary range-xs w-full"
              />
            </div>

            <div class="space-y-1.5 text-xs">
              <div class="flex justify-between">
                <span class="opacity-70">{{ t.surface.bgDim }}</span>
                <span class="font-mono">{{ settings.customBgDim }}%</span>
              </div>
              <input
                v-model.number="settings.customBgDim"
                type="range"
                min="0"
                max="75"
                step="5"
                class="range range-primary range-xs w-full"
              />
            </div>
          </div>

          <!-- Custom Solid / Gradient Color Controls -->
          <div
            v-else-if="settings.ambientScene === 'custom-color'"
            class="space-y-2.5 rounded-xl bg-base-200/55 p-3 text-xs"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="opacity-75">{{ t.surface.primaryColor }}</span>
              <div class="flex items-center gap-2">
                <input
                  v-model="settings.customBgColor"
                  type="color"
                  class="h-7 w-10 cursor-pointer rounded border border-base-content/15 bg-transparent"
                />
                <span class="font-mono opacity-75">{{ settings.customBgColor }}</span>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2">
              <span class="opacity-75">{{ t.surface.gradientColor }}</span>
              <div class="flex items-center gap-1.5">
                <input
                  :value="settings.customBgColor2 || settings.customBgColor"
                  type="color"
                  class="h-7 w-10 cursor-pointer rounded border border-base-content/15 bg-transparent"
                  @input="settings.customBgColor2 = ($event.target as HTMLInputElement).value"
                />
                <button
                  v-if="settings.customBgColor2"
                  type="button"
                  class="btn btn-ghost btn-xs"
                  @click="settings.customBgColor2 = ''"
                >
                  {{ t.surface.clearGradient }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Card & Panel Surface Style -->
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
              :class="settings.surfaceStyle === style ? 'btn-secondary' : 'btn-ghost bg-base-200/70'"
              @click="settings.surfaceStyle = style"
            >
              {{ t.surface[style] }}
            </button>
          </div>
          <div
            v-if="settings.surfaceStyle === 'glass' || settings.surfaceStyle === 'neon'"
            class="space-y-1 rounded-xl bg-base-200/50 px-3 py-2 text-xs"
          >
            <div class="flex justify-between">
              <span class="opacity-70">{{ t.surface.opacity }}</span>
              <span class="font-mono">{{ settings.surfaceOpacity }}%</span>
            </div>
            <input
              v-model.number="settings.surfaceOpacity"
              type="range"
              min="30"
              max="100"
              step="2"
              class="range range-secondary range-xs w-full"
            />
          </div>
        </div>

        <!-- Homepage Sections Toggles -->
        <div class="space-y-2">
          <h3 class="text-xs font-semibold uppercase tracking-wider opacity-65">
            {{ t.drawer.sections }}
          </h3>
          <div class="space-y-1.5 rounded-xl bg-base-200/50 p-3">
            <label class="flex cursor-pointer items-center justify-between text-sm">
              <span>{{ t.sections.pinned }}</span>
              <input v-model="settings.showPinned" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <label class="flex cursor-pointer items-center justify-between text-sm">
              <span>{{ t.sections.recent }}</span>
              <input v-model="settings.showRecent" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <label class="flex cursor-pointer items-center justify-between text-sm">
              <span>{{ t.sections.frequent }}</span>
              <input v-model="settings.showFrequent" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <label class="flex cursor-pointer items-center justify-between text-sm">
              <span>{{ t.directAI }}</span>
              <input v-model="settings.showAIBar" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <label class="flex cursor-pointer items-center justify-between text-sm">
              <span>{{ t.pureSearch }}</span>
              <input v-model="settings.pureSearchMode" type="checkbox" class="toggle toggle-secondary toggle-xs" />
            </label>
          </div>
        </div>

        <!-- Search Engines Manager -->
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

        <!-- Mobile List Mode & Language -->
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

        <!-- Startup & Reset Actions -->
        <div class="space-y-2 pt-2 border-t border-base-content/10">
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
      </aside>
    </div>
  </div>
</template>
