<script setup lang="ts">
import {
  ChevronDown,
  Compass,
  FolderPlus,
  Grid2x2,
  Languages,
  LayoutGrid,
  LayoutList,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Table2,
  Upload,
  Wrench,
} from 'lucide-vue-next'
import { computed } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { DAISY_THEMES } from '../data/defaults'
import type { AmbientScene, ViewMode } from '../types/navigation'

const emit = defineEmits<{
  (e: 'open-add-site'): void
  (e: 'open-add-category'): void
  (e: 'open-batch-import'): void
  (e: 'open-tools'): void
  (e: 'open-settings'): void
  (e: 'open-startup'): void
}>()

const { settings, t, setViewMode, setAmbientScene } = useNavigationStore()

const isDark = computed(() => {
  const found = DAISY_THEMES.find((th) => th.id === settings.value.theme)
  return found?.dark ?? false
})

function toggleQuickTheme() {
  settings.value.theme = isDark.value ? 'nord' : 'night'
}

function toggleLocale() {
  settings.value.locale = settings.value.locale === 'zh' ? 'en' : 'zh'
}

function closeDropdown() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
}

function selectAmbient(scene: AmbientScene) {
  setAmbientScene(scene)
  closeDropdown()
}

const ambientOptions: AmbientScene[] = ['none', 'aurora', 'midnight', 'sunset', 'ocean', 'forest']

const viewOptions: Array<{ id: ViewMode; icon: typeof LayoutGrid }> = [
  { id: 'tile', icon: LayoutGrid },
  { id: 'icon', icon: Grid2x2 },
  { id: 'list', icon: LayoutList },
  { id: 'category', icon: Table2 },
]
</script>

<template>
  <header
    class="navbar sticky top-0 z-30 border-b border-base-content/10 px-3 sm:px-6 transition-colors"
    :class="settings.ambientScene !== 'none' ? 'glass-panel' : 'bg-base-100/95 backdrop-blur'"
  >
    <!-- Left: Clickable Brand Header (opens Ambient / Quick Menu) -->
    <div class="navbar-start gap-1.5 sm:gap-2">
      <div class="dropdown">
        <div
          tabindex="0"
          role="button"
          class="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors hover:bg-base-200/75"
          :title="t.ambientMode"
        >
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-content shadow-sm"
          >
            <Compass class="h-4 w-4" />
          </span>
          <div class="leading-tight">
            <div class="flex items-center gap-1 text-sm font-bold tracking-tight">
              <span>KaleidScope</span>
              <ChevronDown class="h-3.5 w-3.5 opacity-55" />
            </div>
            <div class="text-[11px] opacity-65">
              {{ t.ambientNames[settings.ambientScene] }}
            </div>
          </div>
        </div>

        <ul
          tabindex="0"
          class="menu dropdown-content z-40 mt-2.5 w-56 rounded-box border border-base-content/10 bg-base-100 p-2 shadow-xl"
        >
          <li class="menu-title text-xs">{{ t.ambientMode }}</li>
          <li v-for="scene in ambientOptions" :key="scene">
            <button
              type="button"
              :class="{ 'menu-active': settings.ambientScene === scene }"
              @click="selectAmbient(scene)"
            >
              <Sparkles class="h-3.5 w-3.5" />
              {{ t.ambientNames[scene] }}
            </button>
          </li>
          <div class="divider my-1" />
          <li>
            <button
              type="button"
              @click="settings.pureSearchMode = !settings.pureSearchMode; closeDropdown()"
            >
              <Search class="h-3.5 w-3.5" />
              {{ settings.pureSearchMode ? t.exitPureSearch : t.pureSearch }}
            </button>
          </li>
          <li>
            <button type="button" @click="emit('open-startup'); closeDropdown()">
              <Compass class="h-3.5 w-3.5" />
              {{ t.drawer.showStartupNow }}
            </button>
          </li>
        </ul>
      </div>
    </div>

    <!-- Center: View Mode Tabs (hidden in pure search mode) -->
    <div v-if="!settings.pureSearchMode" class="navbar-center hidden md:flex">
      <div class="join rounded-box bg-base-200/70 p-0.5">
        <button
          v-for="v in viewOptions"
          :key="v.id"
          type="button"
          class="btn btn-xs join-item border-0 gap-1.5"
          :class="
            settings.viewMode === v.id
              ? 'btn-primary shadow-sm'
              : 'btn-ghost opacity-75 hover:opacity-100'
          "
          @click="setViewMode(v.id)"
        >
          <component :is="v.icon" class="h-3.5 w-3.5" />
          <span>{{ t.views[v.id] }}</span>
        </button>
      </div>
    </div>

    <!-- Right: Action Controls -->
    <div class="navbar-end gap-1 sm:gap-1.5">
      <!-- Desktop Quick Actions -->
      <div class="hidden sm:flex items-center gap-1">
        <button
          type="button"
          class="btn btn-primary btn-sm gap-1.5"
          @click="emit('open-add-site')"
        >
          <Plus class="h-4 w-4" />
          <span class="hidden lg:inline">{{ t.addSite }}</span>
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square"
          :title="t.addCategory"
          @click="emit('open-add-category')"
        >
          <FolderPlus class="h-4 w-4" />
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square"
          :title="t.batchImport"
          @click="emit('open-batch-import')"
        >
          <Upload class="h-4 w-4" />
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square"
          :title="t.tools.button"
          @click="emit('open-tools')"
        >
          <Wrench class="h-4 w-4" />
        </button>
      </div>

      <!-- Mobile Collapsed Action Menu -->
      <div class="dropdown dropdown-end sm:hidden">
        <div tabindex="0" role="button" class="btn btn-primary btn-sm btn-square">
          <Plus class="h-4 w-4" />
        </div>
        <ul
          tabindex="0"
          class="menu dropdown-content z-40 mt-3 w-48 rounded-box border border-base-content/10 bg-base-100 p-2 shadow-xl"
        >
          <li>
            <button type="button" @click="emit('open-add-site')">
              <Plus class="h-4 w-4" /> {{ t.addSite }}
            </button>
          </li>
          <li>
            <button type="button" @click="emit('open-add-category')">
              <FolderPlus class="h-4 w-4" /> {{ t.addCategory }}
            </button>
          </li>
          <li>
            <button type="button" @click="emit('open-batch-import')">
              <Upload class="h-4 w-4" /> {{ t.batchImport }}
            </button>
          </li>
          <li>
            <button type="button" @click="emit('open-tools')">
              <Wrench class="h-4 w-4" /> {{ t.tools.button }}
            </button>
          </li>
          <div class="divider my-1" />
          <li class="menu-title text-xs">View</li>
          <li v-for="v in viewOptions" :key="v.id">
            <button
              type="button"
              :class="{ 'menu-active': settings.viewMode === v.id }"
              @click="setViewMode(v.id)"
            >
              <component :is="v.icon" class="h-3.5 w-3.5" />
              {{ t.views[v.id] }}
            </button>
          </li>
        </ul>
      </div>

      <button
        type="button"
        class="btn btn-ghost btn-sm btn-square"
        :title="settings.locale === 'zh' ? 'Switch to English' : '切换中文'"
        @click="toggleLocale"
      >
        <Languages class="h-4 w-4" />
      </button>

      <button
        type="button"
        class="btn btn-ghost btn-sm btn-square"
        :title="isDark ? 'Light Theme' : 'Dark Theme'"
        @click="toggleQuickTheme"
      >
        <Sun v-if="isDark" class="h-4 w-4" />
        <Moon v-else class="h-4 w-4" />
      </button>

      <button
        type="button"
        class="btn btn-ghost btn-sm btn-square"
        :title="t.settings"
        @click="emit('open-settings')"
      >
        <Settings class="h-4 w-4" />
      </button>
    </div>
  </header>
</template>
