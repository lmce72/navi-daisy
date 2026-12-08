<script setup lang="ts">
import {
  ArrowLeftRight,
  ArrowUpLeft,
  ClipboardPaste,
  CloudSun,
  Copy,
  ExternalLink,
  Hourglass,
  Layers,
  Paintbrush,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  SquareMousePointer,
  Timer,
  Trash2,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { type DiyTargetInfo, useNavigationStore } from '../composables/useNavigationStore'
import type {
  ClockStackModule,
  DiyBgMode,
  DiyBorderStyle,
  DiyHoverEffect,
  DiyShadowPreset,
  DiyStyleConfig,
  SettingsSectionId,
} from '../types/navigation'
import {
  DIY_GRADIENT_SWATCHES,
  DIY_STYLE_PRESETS,
  hasActiveDiyStyle,
} from '../utils/diyStyle'

const emit = defineEmits<{
  (e: 'open-settings', section?: SettingsSectionId): void
}>()

const {
  settings,
  activeProfile,
  isExtensionRuntime,
  diyMode,
  selectedDiyTarget,
  diyScope,
  diyClipboard,
  t,
  toggleDiyMode,
  updateActiveProfile,
  diyKeyFor,
  getDiyConfig,
  updateDiyStyle,
  replaceDiyStyle,
  resetDiyStyle,
  resetAllDiyStyles,
  hasDiyStyleFor,
  pushToast,
} = useNavigationStore()

const isZh = computed(() => settings.value.locale === 'zh')
const activeTab = ref<'widget' | 'bg' | 'glass' | 'shape'>('widget')

const selectedWidgetKind = computed<
  | 'navbar-brand'
  | 'navbar-actions'
  | 'navbar-search'
  | 'widget-clock'
  | 'widget-board'
  | 'widget-shortcuts'
  | 'quick-pinned'
  | 'quick-history'
  | 'nav-layout'
  | 'generic'
>(() => {
  const target = selectedDiyTarget.value
  if (!target) return 'generic'
  const { id, group } = target
  if (id === 'navbar-brand') return 'navbar-brand'
  if (id === 'navbar-actions') return 'navbar-actions'
  if (id === 'radar-search' || id === 'navbar-search') return 'navbar-search'
  if (id === 'widget-clock') return 'widget-clock'
  if (id === 'widget-board') return 'widget-board'
  if (id === 'widget-browser' || id === 'widget-shortcuts') return 'widget-shortcuts'
  if (id === 'quick-pinned') return 'quick-pinned'
  if (id === 'quick-history-stack' || id === 'quick-frequent' || id === 'quick-recent') {
    return 'quick-history'
  }
  if (id === 'nav-toolbar' || id.startsWith('cat:') || group === 'category-cards') {
    return 'nav-layout'
  }
  return 'generic'
})

const matchingSettingsSection = computed<SettingsSectionId>(() => {
  switch (selectedWidgetKind.value) {
    case 'navbar-brand':
      return 'theme'
    case 'navbar-search':
      return 'searchAi'
    case 'nav-layout':
      return 'layout'
    default:
      return 'modules'
  }
})

function toggleClockStackMod(mod: ClockStackModule) {
  const cur = Array.isArray(settings.value.clockStackModules)
    ? [...settings.value.clockStackModules]
    : []
  const idx = cur.indexOf(mod)
  if (idx >= 0) cur.splice(idx, 1)
  else cur.push(mod)
  settings.value.clockStackModules = cur
}

interface BoxRect {
  top: number
  left: number
  width: number
  height: number
  borderRadius: string
  label: string
  customized: boolean
}

const hoverBox = ref<BoxRect | null>(null)
const selectedBox = ref<BoxRect | null>(null)
let hoveredEl: HTMLElement | null = null
let selectedEl: HTMLElement | null = null
let rafId: number | null = null

const activeKey = computed(() => {
  if (!selectedDiyTarget.value) return ''
  return diyKeyFor(selectedDiyTarget.value, diyScope.value)
})

const currentCfg = computed<DiyStyleConfig>(() => {
  if (!activeKey.value) return {}
  return getDiyConfig(activeKey.value)
})

const customizedCount = computed(() => Object.keys(settings.value.diyStyles || {}).length)

function extractTargetInfo(el: HTMLElement): DiyTargetInfo | null {
  const id = el.dataset.diyId
  if (!id) return null
  const group = el.dataset.diyGroup || 'custom'
  const label = el.dataset.diyLabel || id
  const groupLabel = el.dataset.diyGroupLabel || group
  const parentEl = el.parentElement?.closest<HTMLElement>('[data-diy-id]')
  return {
    id,
    group,
    label,
    groupLabel,
    parentId: parentEl?.dataset.diyId,
    parentGroup: parentEl?.dataset.diyGroup,
    parentLabel: parentEl?.dataset.diyLabel,
  }
}

function computeConcentricRadius(el: HTMLElement, width: number, height: number): string {
  const raw = getComputedStyle(el).borderRadius
  if (!raw || raw === '0px') return '4px'
  const halfMin = Math.min(width, height) / 2
  const parts = raw.split(/\s+/).map((tok) => {
    const px = Number.parseFloat(tok)
    if (!Number.isFinite(px)) return tok
    if (px >= halfMin - 0.5) return '9999px'
    return `${Math.round(px + 2)}px`
  })
  return parts.join(' ')
}

function measureRect(el: HTMLElement | null): BoxRect | null {
  if (!el || !document.contains(el)) return null
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return null
  return {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
    borderRadius: computeConcentricRadius(el, r.width, r.height),
    label: el.dataset.diyLabel || el.dataset.diyId || '',
    customized: hasDiyStyleFor(el.dataset.diyId || '', el.dataset.diyGroup),
  }
}

watch(
  currentCfg,
  () => {
    nextTick(syncOverlays)
  },
  { deep: true },
)

function syncOverlays() {
  if (!diyMode.value) {
    hoverBox.value = null
    selectedBox.value = null
    return
  }
  if (selectedDiyTarget.value && (!selectedEl || selectedEl.dataset.diyId !== selectedDiyTarget.value.id || !document.contains(selectedEl))) {
    selectedEl = document.querySelector<HTMLElement>(`[data-diy-id="${CSS.escape(selectedDiyTarget.value.id)}"]`)
  }
  selectedBox.value = measureRect(selectedEl)
  hoverBox.value = hoveredEl && hoveredEl !== selectedEl ? measureRect(hoveredEl) : null
}

function scheduleOverlaySync() {
  if (rafId !== null) return
  rafId = window.requestAnimationFrame(() => {
    rafId = null
    syncOverlays()
  })
}

function onPointerMove(e: MouseEvent) {
  if (!diyMode.value) return
  const target = e.target as HTMLElement | null
  if (!target || target.closest('[data-diy-ui]') || target.closest('[data-diy-toggle]')) {
    hoveredEl = null
    scheduleOverlaySync()
    return
  }
  const el = target.closest<HTMLElement>('[data-diy-id]')
  hoveredEl = el
  scheduleOverlaySync()
}

function onCaptureClick(e: MouseEvent) {
  if (!diyMode.value) return
  const target = e.target as HTMLElement | null
  if (!target) return
  if (target.closest('[data-diy-ui]') || target.closest('[data-diy-toggle]')) return

  const el = target.closest<HTMLElement>('[data-diy-id]')
  if (!el) return

  e.preventDefault()
  e.stopPropagation()

  const info = extractTargetInfo(el)
  if (!info) return
  selectedEl = el
  selectedDiyTarget.value = info
  diyScope.value = 'single'
  scheduleOverlaySync()
}

function selectParentTarget() {
  const cur = selectedDiyTarget.value
  if (!cur?.parentId) return
  const el = document.querySelector<HTMLElement>(`[data-diy-id="${CSS.escape(cur.parentId)}"]`)
  if (!el) return
  const info = extractTargetInfo(el)
  if (!info) return
  selectedEl = el
  selectedDiyTarget.value = info
  diyScope.value = 'single'
  scheduleOverlaySync()
}

function patchStyle(patch: Partial<DiyStyleConfig>) {
  if (!activeKey.value) return
  updateDiyStyle(activeKey.value, patch)
  scheduleOverlaySync()
}

function applyPreset(cfg: DiyStyleConfig) {
  if (!activeKey.value) return
  replaceDiyStyle(activeKey.value, cfg)
  scheduleOverlaySync()
}

function swapGradientColors() {
  const c1 = currentCfg.value.bgColor1 || '#4c78dd'
  const c2 = currentCfg.value.bgColor2 || '#8b5cf6'
  patchStyle({ bgColor1: c2, bgColor2: c1 })
}

function copyCurrentStyle() {
  if (!activeKey.value) return
  const cfg = getDiyConfig(activeKey.value)
  if (!hasActiveDiyStyle(cfg)) return
  diyClipboard.value = JSON.parse(JSON.stringify(cfg)) as DiyStyleConfig
  pushToast(t.value.diy.copied, 'info')
}

function pasteClipboardStyle() {
  if (!activeKey.value || !diyClipboard.value) return
  replaceDiyStyle(activeKey.value, diyClipboard.value)
  pushToast(t.value.diy.pasted, 'success')
  scheduleOverlaySync()
}

function resetCurrentTarget() {
  if (!activeKey.value) return
  resetDiyStyle(activeKey.value)
  scheduleOverlaySync()
}

watch(diyMode, (on) => {
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('diy-mode-active', on)
  }
  if (!on) {
    hoveredEl = null
    selectedEl = null
    hoverBox.value = null
    selectedBox.value = null
  } else {
    scheduleOverlaySync()
  }
})

watch(
  () => settings.value.diyStyles,
  () => {
    if (diyMode.value) scheduleOverlaySync()
  },
  { deep: true },
)

onMounted(() => {
  window.addEventListener('mousemove', onPointerMove, { passive: true })
  window.addEventListener('click', onCaptureClick, true)
  window.addEventListener('scroll', scheduleOverlaySync, { passive: true })
  window.addEventListener('resize', scheduleOverlaySync, { passive: true })
})

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.body.classList.remove('diy-mode-active')
  }
  if (rafId !== null) window.cancelAnimationFrame(rafId)
  window.removeEventListener('mousemove', onPointerMove)
  window.removeEventListener('click', onCaptureClick, true)
  window.removeEventListener('scroll', scheduleOverlaySync)
  window.removeEventListener('resize', scheduleOverlaySync)
})

const bgModes: Array<{ id: DiyBgMode; zh: string; en: string }> = [
  { id: 'default', zh: '默认', en: 'Default' },
  { id: 'solid', zh: '纯色', en: 'Solid' },
  { id: 'linear', zh: '线性渐变', en: 'Linear' },
  { id: 'radial', zh: '径向渐变', en: 'Radial' },
  { id: 'transparent', zh: '全透明', en: 'Clear' },
]

const borderStyles: Array<{ id: DiyBorderStyle; zh: string; en: string }> = [
  { id: 'default', zh: '默认', en: 'Default' },
  { id: 'solid', zh: '实线', en: 'Solid' },
  { id: 'dashed', zh: '虚线', en: 'Dashed' },
  { id: 'dotted', zh: '点线', en: 'Dotted' },
  { id: 'none', zh: '无边框', en: 'None' },
]

const shadowPresets: Array<{ id: DiyShadowPreset; zh: string; en: string }> = [
  { id: 'default', zh: '默认', en: 'Default' },
  { id: 'none', zh: '无', en: 'None' },
  { id: 'soft', zh: '柔和', en: 'Soft' },
  { id: 'elevated', zh: '悬浮', en: 'Elevated' },
  { id: 'glow', zh: '霓虹发光', en: 'Glow' },
]

const hoverEffects: Array<{ id: DiyHoverEffect; zh: string; en: string }> = [
  { id: 'default', zh: '默认', en: 'Default' },
  { id: 'none', zh: '静止', en: 'None' },
  { id: 'lift', zh: '微上浮', en: 'Lift' },
  { id: 'scale', zh: '轻缩放', en: 'Scale' },
  { id: 'glow', zh: '光晕高亮', en: 'Glow' },
]
</script>

<template>
  <Teleport to="body">
    <template v-if="diyMode">
      <!-- 1. Hover Element Inspector Outline -->
      <div
        v-if="hoverBox"
        class="pointer-events-none fixed z-[70] border-2 border-dashed border-primary/85 bg-primary/8 transition-all duration-75"
        :style="{
          top: `${hoverBox.top - 2}px`,
          left: `${hoverBox.left - 2}px`,
          width: `${hoverBox.width + 4}px`,
          height: `${hoverBox.height + 4}px`,
          borderRadius: hoverBox.borderRadius,
        }"
      >
        <div
          class="absolute -top-6 left-0 flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-content shadow-md whitespace-nowrap"
        >
          <span>{{ hoverBox.label }}</span>
          <span v-if="hoverBox.customized" class="opacity-85">· DIY</span>
        </div>
      </div>

      <!-- 2. Selected Element Solid Ring -->
      <div
        v-if="selectedBox"
        class="pointer-events-none fixed z-[71] border-2 border-primary shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-primary)_28%,transparent)] transition-all duration-100"
        :style="{
          top: `${selectedBox.top - 2}px`,
          left: `${selectedBox.left - 2}px`,
          width: `${selectedBox.width + 4}px`,
          height: `${selectedBox.height + 4}px`,
          borderRadius: selectedBox.borderRadius,
        }"
      >
        <div
          class="absolute -top-6 right-0 flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-content shadow-md whitespace-nowrap"
        >
          <Paintbrush class="h-2.5 w-2.5" />
          <span>{{ selectedBox.label }}</span>
        </div>
      </div>

      <!-- 3. Bottom-Center Floating DIY Mode HUD -->
      <div
        data-diy-ui="true"
        class="fixed bottom-4 left-1/2 z-[75] flex max-w-[95vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-full border border-primary/40 bg-base-100/95 px-3.5 py-2 shadow-2xl backdrop-blur-xl"
      >
        <span class="flex items-center gap-1.5 text-xs font-semibold text-primary">
          <SquareMousePointer class="h-4 w-4 shrink-0" />
          <span class="hidden sm:inline">{{ t.diy.activeBanner }}</span>
          <span class="sm:hidden">{{ isZh ? 'DIY 模式 · 点击组件编辑' : 'DIY Mode · Tap to style' }}</span>
        </span>
        <span v-if="customizedCount > 0" class="badge badge-primary badge-soft badge-xs">
          {{ customizedCount }}
        </span>
        <div class="flex items-center gap-1">
          <button
            v-if="customizedCount > 0"
            type="button"
            class="btn btn-ghost btn-xs rounded-full text-error gap-1"
            @click="resetAllDiyStyles"
          >
            <Trash2 class="h-3 w-3" />
            <span>{{ t.diy.resetAll }}</span>
          </button>
          <button
            type="button"
            class="btn btn-primary btn-xs rounded-full gap-1"
            @click="toggleDiyMode(false)"
          >
            <X class="h-3 w-3" />
            <span>{{ t.diy.exit }}</span>
          </button>
        </div>
      </div>

      <!-- 4. Floating Style Inspector Panel (Right Side) -->
      <aside
        v-if="selectedDiyTarget"
        data-diy-ui="true"
        class="fixed right-3 z-[78] flex max-h-[calc(100vh-11rem)] w-[26.5rem] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-3xl border border-base-content/15 bg-base-100/96 shadow-2xl backdrop-blur-2xl"
        style="top: calc(var(--navbar-height, 4.5rem) + 0.35rem)"
      >
        <!-- Header -->
        <div class="border-b border-base-content/10 px-4 py-3 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 text-sm font-bold">
                <Paintbrush class="h-4 w-4 shrink-0 text-primary" />
                <span class="truncate">
                  {{ diyScope === 'group' ? selectedDiyTarget.groupLabel : selectedDiyTarget.label }}
                </span>
              </div>
              <button
                v-if="selectedDiyTarget.parentId"
                type="button"
                class="mt-0.5 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                @click="selectParentTarget"
              >
                <ArrowUpLeft class="h-3 w-3" />
                <span>{{ isZh ? '选中父级：' : 'Select parent: ' }}{{ selectedDiyTarget.parentLabel }}</span>
              </button>
            </div>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle"
              @click="selectedDiyTarget = null; selectedEl = null; selectedBox = null"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <!-- Scope Toggle: Single Card vs Whole Group -->
          <div class="grid grid-cols-2 gap-1 rounded-xl bg-base-200/80 p-1">
            <button
              type="button"
              class="btn btn-xs border-0 rounded-lg"
              :class="diyScope === 'single' ? 'btn-primary shadow-xs' : 'btn-ghost opacity-75'"
              @click="diyScope = 'single'"
            >
              {{ t.diy.scopeSingle }}
            </button>
            <button
              type="button"
              class="btn btn-xs border-0 rounded-lg gap-1"
              :class="diyScope === 'group' ? 'btn-primary shadow-xs' : 'btn-ghost opacity-75'"
              @click="diyScope = 'group'"
            >
              <Layers class="h-3 w-3" />
              <span>{{ t.diy.scopeGroup }}</span>
            </button>
          </div>
        </div>

        <!-- Scrollable Inspector Body -->
        <div class="flex-1 overflow-y-auto px-4 py-3 space-y-3.5 text-xs">
          <!-- One-Click Style Presets -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1 font-semibold opacity-75">
                <Sparkles class="h-3.5 w-3.5 text-primary" />
                {{ isZh ? '一键灵感预设' : 'Quick Presets' }}
              </span>
            </div>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="preset in DIY_STYLE_PRESETS"
                :key="preset.id"
                type="button"
                class="group flex flex-col items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/50 p-1.5 transition-all hover:border-primary/50 hover:scale-[1.03]"
                @click="applyPreset(preset.config)"
              >
                <span
                  class="h-6 w-full rounded-lg border border-white/20 shadow-xs"
                  :style="{ background: preset.previewBg }"
                />
                <span class="w-full truncate text-center text-xs font-medium">
                  {{ isZh ? preset.nameZh : preset.nameEn }}
                </span>
              </button>
            </div>
          </div>

          <!-- Category Tabs -->
          <div class="grid grid-cols-4 gap-1 rounded-xl bg-base-200/80 p-1">
            <button
              type="button"
              class="btn btn-xs border-0 rounded-lg whitespace-nowrap px-1"
              :class="activeTab === 'widget' ? 'btn-primary shadow-xs' : 'btn-ghost opacity-80'"
              @click="activeTab = 'widget'"
            >
              {{ isZh ? '组件设置' : 'Widget' }}
            </button>
            <button
              type="button"
              class="btn btn-xs border-0 rounded-lg whitespace-nowrap px-1"
              :class="activeTab === 'bg' ? 'btn-neutral shadow-xs' : 'btn-ghost opacity-75'"
              @click="activeTab = 'bg'"
            >
              {{ isZh ? '背景渐变' : 'Fill' }}
            </button>
            <button
              type="button"
              class="btn btn-xs border-0 rounded-lg whitespace-nowrap px-1"
              :class="activeTab === 'glass' ? 'btn-neutral shadow-xs' : 'btn-ghost opacity-75'"
              @click="activeTab = 'glass'"
            >
              {{ isZh ? '毛玻璃' : 'Glass' }}
            </button>
            <button
              type="button"
              class="btn btn-xs border-0 rounded-lg whitespace-nowrap px-1"
              :class="activeTab === 'shape' ? 'btn-neutral shadow-xs' : 'btn-ghost opacity-75'"
              @click="activeTab = 'shape'"
            >
              {{ isZh ? '形态高级' : 'Shape' }}
            </button>
          </div>

          <!-- TAB 0: Contextual Component Functional Settings -->
          <div v-if="activeTab === 'widget'" class="space-y-3 rounded-2xl border border-base-content/10 bg-base-200/45 p-3">
            <!-- 1. Navbar Brand -->
            <template v-if="selectedWidgetKind === 'navbar-brand'">
              <div class="space-y-1.5">
                <label class="block font-medium opacity-80">{{ t.drawer.siteTitle }}</label>
                <input
                  v-model="settings.siteTitle"
                  type="text"
                  class="input input-bordered input-xs w-full"
                  placeholder="AstroScope Navi"
                />
              </div>
              <div class="space-y-1.5">
                <label class="block font-medium opacity-80">{{ t.drawer.profileName }}</label>
                <input
                  :value="activeProfile.name"
                  type="text"
                  class="input input-bordered input-xs w-full"
                  @input="updateActiveProfile({ name: ($event.target as HTMLInputElement).value })"
                />
              </div>
              <div class="space-y-1.5">
                <span class="block font-medium opacity-80">{{ t.drawer.colorMode }}</span>
                <div class="grid grid-cols-3 gap-1">
                  <button
                    v-for="m in (['system', 'light', 'dark'] as const)"
                    :key="m"
                    type="button"
                    class="btn btn-xs"
                    :class="activeProfile.colorMode === m ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                    @click="updateActiveProfile({ colorMode: m })"
                  >
                    {{ m === 'system' ? t.drawer.modeSystem : m === 'light' ? t.drawer.modeLight : t.drawer.modeDark }}
                  </button>
                </div>
              </div>
            </template>

            <!-- 2. Navbar Actions Pill -->
            <template v-else-if="selectedWidgetKind === 'navbar-actions'">
              <div class="font-semibold opacity-80">
                {{ isZh ? '顶栏快捷按钮显隐' : 'Top Bar Buttons' }}
              </div>
              <div class="grid grid-cols-2 gap-x-3 gap-y-2">
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ t.addSite }}</span>
                  <input v-model="settings.navbarButtons.addSite" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ t.addCategory }}</span>
                  <input v-model="settings.navbarButtons.addCategory" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ isZh ? '云同步 / 批量' : 'Cloud Sync' }}</span>
                  <input v-model="settings.navbarButtons.cloudSync" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ t.tools.button }}</span>
                  <input v-model="settings.navbarButtons.tools" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ isZh ? '切换语言' : 'Language' }}</span>
                  <input v-model="settings.navbarButtons.language" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ isZh ? '深浅色切换' : 'Color Mode' }}</span>
                  <input v-model="settings.navbarButtons.colorMode" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ isZh ? '自定义模式' : 'DIY Mode' }}</span>
                  <input v-model="settings.navbarButtons.diyMode" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
                <label v-if="!isExtensionRuntime" class="flex cursor-pointer items-center justify-between gap-2">
                  <span class="truncate">{{ isZh ? '安装扩展' : 'Install Ext' }}</span>
                  <input v-model="settings.navbarButtons.installExt" type="checkbox" class="toggle toggle-primary toggle-xs" />
                </label>
              </div>
              <label class="flex cursor-pointer items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <span>{{ t.sections.floatingIconLabels }}</span>
                <input v-model="settings.floatingIconLabels" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
            </template>

            <!-- 3. Navbar Search -->
            <template v-else-if="selectedWidgetKind === 'navbar-search'">
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ t.directAI }}</span>
                <input v-model="settings.showAIBar" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ t.pureSearch }}</span>
                <input v-model="settings.pureSearchMode" type="checkbox" class="toggle toggle-secondary toggle-xs" />
              </label>
            </template>

            <!-- 4. Clock & Calendar Card -->
            <template v-else-if="selectedWidgetKind === 'widget-clock'">
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示秒数' : 'Show seconds' }}</span>
                <input v-model="settings.clockShowSeconds" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '24 小时制（关为 12 小时）' : '24-Hour Format' }}</span>
                <input v-model="settings.clockUse24Hour" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '时钟内显示天气' : 'Show Weather' }}</span>
                <input v-model="settings.clockShowWeather" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '日历显示农历与宜忌' : 'Lunar & Almanac' }}</span>
                <input v-model="settings.clockShowLunarAlmanac" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '日历显示今日特点与年进度' : 'Day Highlights' }}</span>
                <input v-model="settings.clockShowDayHighlights" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <div class="space-y-1.5 border-t border-base-content/10 pt-2">
                <div class="font-medium opacity-80">{{ isZh ? '叠加子卡片（翻页切换）' : 'Stack Modules' }}</div>
                <div class="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    class="btn btn-xs gap-1"
                    :class="(settings.clockStackModules || []).includes('stopwatch') ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                    @click="toggleClockStackMod('stopwatch')"
                  >
                    <Timer class="h-3.5 w-3.5" />
                    <span>{{ isZh ? '秒表' : 'Watch' }}</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs gap-1"
                    :class="(settings.clockStackModules || []).includes('countdown') ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                    @click="toggleClockStackMod('countdown')"
                  >
                    <Hourglass class="h-3.5 w-3.5" />
                    <span>{{ isZh ? '倒计时' : 'Timer' }}</span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs gap-1"
                    :class="(settings.clockStackModules || []).includes('weather') ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                    @click="toggleClockStackMod('weather')"
                  >
                    <CloudSun class="h-3.5 w-3.5" />
                    <span>{{ isZh ? '天气卡' : 'Weather' }}</span>
                  </button>
                </div>
              </div>
              <label class="flex cursor-pointer items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <span>{{ isZh ? '显示此组件卡片' : 'Show Clock Card' }}</span>
                <input v-model="settings.showClockCalendar" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
            </template>

            <!-- 5. Personal Board Card -->
            <template v-else-if="selectedWidgetKind === 'widget-board'">
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '多文档自动轮播' : 'Auto-Rotate Docs' }}</span>
                <input v-model="settings.boardAutoRotate" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <div v-if="settings.boardAutoRotate" class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="opacity-75">{{ isZh ? '轮播间隔' : 'Interval' }}</span>
                  <span class="font-mono text-primary">{{ settings.boardRotateInterval }}s</span>
                </div>
                <input
                  v-model.number="settings.boardRotateInterval"
                  type="range"
                  min="3"
                  max="30"
                  step="1"
                  class="range range-primary range-xs w-full"
                />
              </div>
              <label class="flex cursor-pointer items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <span>{{ isZh ? '显示个人看板卡片' : 'Show Board Card' }}</span>
                <input v-model="settings.showBoardCard" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
            </template>

            <!-- 6. Browser Shortcuts Card -->
            <template v-else-if="selectedWidgetKind === 'widget-shortcuts'">
              <div class="flex items-center justify-between gap-2">
                <span class="opacity-80">{{ t.sections.browserScheme }}</span>
                <select v-model="settings.browserScheme" class="select select-bordered select-xs w-28">
                  <option value="auto">Auto</option>
                  <option value="chrome">chrome://</option>
                  <option value="brave">brave://</option>
                  <option value="edge">edge://</option>
                </select>
              </div>
              <div class="grid grid-cols-2 gap-1.5">
                <label
                  v-for="key in (['bookmarks', 'history', 'downloads', 'extensions', 'settings', 'passwords', 'devtools'] as const)"
                  :key="key"
                  class="flex cursor-pointer items-center gap-1.5"
                >
                  <input
                    v-model="settings.browserShortcuts[key]"
                    type="checkbox"
                    class="checkbox checkbox-primary checkbox-xs"
                  />
                  <span class="truncate">{{ t.sections.browserItems[key] }}</span>
                </label>
              </div>
              <label class="flex cursor-pointer items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <span>{{ isZh ? '显示浏览器快捷卡片' : 'Show Shortcuts Card' }}</span>
                <input v-model="settings.showBrowserShortcuts" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
            </template>

            <!-- 7. Pinned Quick Card -->
            <template v-else-if="selectedWidgetKind === 'quick-pinned'">
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示网站名称' : 'Show Site Name' }}</span>
                <input v-model="settings.showPinnedLabels" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示数量徽章' : 'Show Count Badge' }}</span>
                <input v-model="settings.showQuickCardBadges" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2 border-t border-base-content/10 pt-2">
                <span>{{ isZh ? '显示固定置顶卡片' : 'Show Pinned Card' }}</span>
                <input v-model="settings.showPinned" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
            </template>

            <!-- 8. Frequent / Recent History Card -->
            <template v-else-if="selectedWidgetKind === 'quick-history'">
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span class="font-medium">{{ isZh ? '合并最常/最近为单卡' : 'Merge Frequent & Recent' }}</span>
                <input v-model="settings.mergeFrequentRecentCard" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示访问次数' : 'Show Visits' }}</span>
                <input v-model="settings.showClickCounts" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示网站名称' : 'Show Site Name' }}</span>
                <input v-model="settings.showSiteUrl" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示数量徽章' : 'Show Count Badge' }}</span>
                <input v-model="settings.showQuickCardBadges" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示已收录标记' : 'Show Saved Mark' }}</span>
                <input v-model="settings.showCollectedBadge" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
            </template>

            <!-- 9. Navigation Toolbar & Category Cards -->
            <template v-else-if="selectedWidgetKind === 'nav-layout'">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between">
                  <span class="opacity-80">{{ isZh ? '每行分类卡片（桌面 2–5）' : 'Cards / Row (PC)' }}</span>
                  <span class="font-mono font-semibold text-primary">{{ settings.navGridColsDesktop }}</span>
                </div>
                <div class="grid grid-cols-4 gap-1">
                  <button
                    v-for="n in [2, 3, 4, 5]"
                    :key="`diy-nav-${n}`"
                    type="button"
                    class="btn btn-xs"
                    :class="settings.navGridColsDesktop === n ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                    @click="settings.navGridColsDesktop = n"
                  >
                    {{ n }}
                  </button>
                </div>
              </div>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '显示分类右侧数量' : 'Show Category Counts' }}</span>
                <input v-model="settings.showCategoryCounts" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <label class="flex cursor-pointer items-center justify-between gap-2">
                <span>{{ isZh ? '多行磁贴每行等高' : 'Uniform Tile Height' }}</span>
                <input v-model="settings.categoryTileUniformHeight" type="checkbox" class="toggle toggle-primary toggle-xs" />
              </label>
              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="opacity-80">{{ t.drawer.iconSize }}</span>
                  <span class="font-mono text-primary">{{ settings.iconSize }}px</span>
                </div>
                <input
                  v-model.number="settings.iconSize"
                  type="range"
                  min="16"
                  max="56"
                  step="2"
                  class="range range-primary range-xs w-full"
                />
              </div>
              <div class="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  class="btn btn-xs"
                  :class="settings.iconBoxStyle === 'frameless' ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                  @click="settings.iconBoxStyle = 'frameless'"
                >
                  {{ isZh ? '透明去框' : 'Frameless' }}
                </button>
                <button
                  type="button"
                  class="btn btn-xs"
                  :class="settings.iconBoxStyle === 'card' ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                  @click="settings.iconBoxStyle = 'card'"
                >
                  {{ isZh ? '默认底框' : 'Card' }}
                </button>
                <button
                  type="button"
                  class="btn btn-xs"
                  :class="settings.iconBoxStyle === 'light-pad' ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
                  @click="settings.iconBoxStyle = 'light-pad'"
                >
                  {{ isZh ? '浅色柔底' : 'Light' }}
                </button>
              </div>
            </template>

            <!-- Fallback -->
            <template v-else>
              <div class="text-xs opacity-70">
                {{ isZh ? '请切换到「背景渐变 / 毛玻璃 / 形态高级」自定义该组件外观，或直达完整设置。' : 'Switch to Fill / Glass / Shape tabs to style this element, or open full settings.' }}
              </div>
            </template>

            <div class="border-t border-base-content/10 pt-2">
              <button
                type="button"
                class="btn btn-ghost btn-xs w-full justify-between rounded-xl bg-base-100/75 hover:bg-primary/15 hover:text-primary"
                @click="emit('open-settings', matchingSettingsSection)"
              >
                <span>{{ isZh ? '打开完整设置项' : 'Open Full Settings' }}</span>
                <ExternalLink class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <!-- TAB 1: Background & Gradients -->
          <div v-else-if="activeTab === 'bg'" class="space-y-3">
            <div class="space-y-1.5">
              <div class="font-semibold opacity-75">{{ isZh ? '填充模式' : 'Fill Mode' }}</div>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="bm in bgModes"
                  :key="bm.id"
                  type="button"
                  class="btn btn-xs flex-1 min-w-[4.25rem] whitespace-nowrap px-2 border"
                  :class="
                    (currentCfg.bgMode || 'default') === bm.id
                      ? 'btn-primary border-primary'
                      : 'btn-ghost border-base-content/10'
                  "
                  @click="patchStyle({ bgMode: bm.id })"
                >
                  {{ isZh ? bm.zh : bm.en }}
                </button>
              </div>
            </div>

            <template v-if="currentCfg.bgMode === 'solid' || currentCfg.bgMode === 'linear' || currentCfg.bgMode === 'radial'">
              <div class="space-y-2 rounded-2xl border border-base-content/10 bg-base-200/45 p-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <label class="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="color"
                        class="color-circle h-6 w-6 border border-base-content/25"
                        :value="currentCfg.bgColor1 || '#4c78dd'"
                        @input="patchStyle({ bgColor1: ($event.target as HTMLInputElement).value })"
                      />
                      <span class="opacity-75">{{ isZh ? '主色' : 'C1' }}</span>
                    </label>
                    <label
                      v-if="currentCfg.bgMode === 'linear' || currentCfg.bgMode === 'radial'"
                      class="flex items-center gap-1.5 cursor-pointer"
                    >
                      <input
                        type="color"
                        class="color-circle h-6 w-6 border border-base-content/25"
                        :value="currentCfg.bgColor2 || '#8b5cf6'"
                        @input="patchStyle({ bgColor2: ($event.target as HTMLInputElement).value })"
                      />
                      <span class="opacity-75">{{ isZh ? '副色' : 'C2' }}</span>
                    </label>
                    <label
                      v-if="currentCfg.bgMode === 'linear' || currentCfg.bgMode === 'radial'"
                      class="flex items-center gap-1.5 cursor-pointer"
                    >
                      <input
                        type="color"
                        class="color-circle h-6 w-6 border border-base-content/25"
                        :value="currentCfg.bgColor3 || '#ec4899'"
                        @input="patchStyle({ bgColor3: ($event.target as HTMLInputElement).value })"
                      />
                      <span class="opacity-75">{{ isZh ? '三色' : 'C3' }}</span>
                    </label>
                  </div>
                  <div class="flex items-center gap-1">
                    <button
                      v-if="currentCfg.bgColor3"
                      type="button"
                      class="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 text-xs"
                      @click="patchStyle({ bgColor3: '' })"
                    >
                      {{ isZh ? '去三色' : '-C3' }}
                    </button>
                    <button
                      v-if="currentCfg.bgMode === 'linear' || currentCfg.bgMode === 'radial'"
                      type="button"
                      class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                      :title="isZh ? '互换主副色' : 'Swap colors'"
                      @click="swapGradientColors"
                    >
                      <ArrowLeftRight class="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <!-- Gradient Swatches -->
                <div
                  v-if="currentCfg.bgMode === 'linear' || currentCfg.bgMode === 'radial'"
                  class="flex flex-wrap gap-1.5 pt-1"
                >
                  <button
                    v-for="sw in DIY_GRADIENT_SWATCHES"
                    :key="sw.name"
                    type="button"
                    class="h-5 w-7 rounded-full border border-white/25 shadow-xs transition-transform hover:scale-110"
                    :title="sw.name"
                    :style="{
                      background: sw.c3
                        ? `linear-gradient(135deg, ${sw.c1}, ${sw.c2}, ${sw.c3})`
                        : `linear-gradient(135deg, ${sw.c1}, ${sw.c2})`,
                    }"
                    @click="patchStyle({ bgColor1: sw.c1, bgColor2: sw.c2, bgColor3: sw.c3 || '' })"
                  />
                </div>
              </div>

              <!-- Gradient Angle -->
              <div v-if="currentCfg.bgMode === 'linear'" class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="opacity-75">{{ isZh ? '渐变角度' : 'Gradient Angle' }}</span>
                  <div class="flex items-center gap-1">
                    <button
                      v-for="ang in [45, 90, 135, 180]"
                      :key="ang"
                      type="button"
                      class="badge badge-xs cursor-pointer"
                      :class="(currentCfg.bgAngle ?? 135) === ang ? 'badge-primary' : 'badge-ghost'"
                      @click="patchStyle({ bgAngle: ang })"
                    >
                      {{ ang }}°
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  min="0"
                  max="360"
                  step="5"
                  class="range range-primary range-xs"
                  :value="currentCfg.bgAngle ?? 135"
                  @input="patchStyle({ bgAngle: Number(($event.target as HTMLInputElement).value) })"
                />
              </div>

              <!-- Background Opacity -->
              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="opacity-75">{{ isZh ? '填充不透明度' : 'Fill Opacity' }}</span>
                  <span class="font-mono font-semibold">{{ currentCfg.bgOpacity ?? 72 }}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="2"
                  class="range range-primary range-xs"
                  :value="currentCfg.bgOpacity ?? 72"
                  @input="patchStyle({ bgOpacity: Number(($event.target as HTMLInputElement).value) })"
                />
              </div>
            </template>
          </div>

          <!-- TAB 2: Glassmorphism & Border & Glow -->
          <div v-else-if="activeTab === 'glass'" class="space-y-3">
            <!-- Blur Concentration -->
            <div class="space-y-2 rounded-2xl border border-base-content/10 bg-base-200/45 p-2.5">
              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="font-semibold opacity-80">{{ isZh ? '毛玻璃模糊浓度' : 'Backdrop Blur' }}</span>
                  <span class="font-mono font-semibold">
                    {{ currentCfg.backdropBlur !== undefined ? `${currentCfg.backdropBlur}px` : (isZh ? '跟随主题' : 'Auto') }}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="48"
                  step="1"
                  class="range range-primary range-xs"
                  :value="currentCfg.backdropBlur ?? 18"
                  @input="patchStyle({ backdropBlur: Number(($event.target as HTMLInputElement).value) })"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="opacity-75">{{ isZh ? '背景通透饱和度' : 'Backdrop Saturate' }}</span>
                  <span class="font-mono">{{ currentCfg.backdropSaturate ?? 145 }}%</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="240"
                  step="5"
                  class="range range-secondary range-xs"
                  :value="currentCfg.backdropSaturate ?? 145"
                  @input="patchStyle({ backdropSaturate: Number(($event.target as HTMLInputElement).value) })"
                />
              </div>

              <div class="space-y-1">
                <div class="flex items-center justify-between">
                  <span class="opacity-75">{{ isZh ? '背景明暗微调' : 'Backdrop Brightness' }}</span>
                  <span class="font-mono">{{ currentCfg.backdropBrightness ?? 100 }}%</span>
                </div>
                <input
                  type="range"
                  min="60"
                  max="150"
                  step="2"
                  class="range range-accent range-xs"
                  :value="currentCfg.backdropBrightness ?? 100"
                  @input="patchStyle({ backdropBrightness: Number(($event.target as HTMLInputElement).value) })"
                />
              </div>
            </div>

            <!-- Border Controls -->
            <div class="space-y-2">
              <div class="font-semibold opacity-75">{{ isZh ? '边框样式' : 'Border Style' }}</div>
              <div class="grid grid-cols-5 gap-1">
                <button
                  v-for="bs in borderStyles"
                  :key="bs.id"
                  type="button"
                  class="btn btn-xs px-1 border"
                  :class="
                    (currentCfg.borderStyle || 'default') === bs.id
                      ? 'btn-primary border-primary'
                      : 'btn-ghost border-base-content/10'
                  "
                  @click="patchStyle({ borderStyle: bs.id })"
                >
                  {{ isZh ? bs.zh : bs.en }}
                </button>
              </div>

              <div
                v-if="currentCfg.borderStyle !== 'none'"
                class="flex items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-200/40 px-2.5 py-2"
              >
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="color"
                    class="color-circle h-5 w-5 border border-base-content/25"
                    :value="currentCfg.borderColor || '#94a3b8'"
                    @input="patchStyle({ borderColor: ($event.target as HTMLInputElement).value })"
                  />
                  <span class="opacity-75">{{ isZh ? '边框色' : 'Color' }}</span>
                </label>
                <div class="flex items-center gap-1.5">
                  <span class="opacity-65">{{ isZh ? '粗细' : 'W' }}</span>
                  <input
                    type="range"
                    min="0"
                    max="4"
                    step="1"
                    class="range range-primary range-xs w-14"
                    :value="currentCfg.borderWidth ?? 1"
                    @input="patchStyle({ borderWidth: Number(($event.target as HTMLInputElement).value) })"
                  />
                  <span class="font-mono w-6">{{ currentCfg.borderWidth ?? 1 }}px</span>
                </div>
                <div class="flex items-center gap-1">
                  <span class="opacity-65">{{ isZh ? '透' : 'α' }}</span>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    step="5"
                    class="range range-primary range-xs w-14"
                    :value="currentCfg.borderOpacity ?? 45"
                    @input="patchStyle({ borderOpacity: Number(($event.target as HTMLInputElement).value) })"
                  />
                </div>
              </div>
            </div>

            <!-- Shadow & Neon Glow -->
            <div class="space-y-2">
              <div class="font-semibold opacity-75">{{ isZh ? '阴影与发光' : 'Shadow & Glow' }}</div>
              <div class="grid grid-cols-5 gap-1">
                <button
                  v-for="sp in shadowPresets"
                  :key="sp.id"
                  type="button"
                  class="btn btn-xs px-1 border"
                  :class="
                    (currentCfg.shadowPreset || 'default') === sp.id
                      ? 'btn-primary border-primary'
                      : 'btn-ghost border-base-content/10'
                  "
                  @click="patchStyle({ shadowPreset: sp.id })"
                >
                  {{ isZh ? sp.zh : sp.en }}
                </button>
              </div>
              <div
                v-if="currentCfg.shadowPreset === 'glow'"
                class="flex items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-200/40 px-2.5 py-2"
              >
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="color"
                    class="color-circle h-5 w-5 border border-base-content/25"
                    :value="currentCfg.glowColor || '#6366f1'"
                    @input="patchStyle({ glowColor: ($event.target as HTMLInputElement).value })"
                  />
                  <span class="opacity-75">{{ isZh ? '光晕色' : 'Glow' }}</span>
                </label>
                <div class="flex flex-1 items-center gap-2">
                  <input
                    type="range"
                    min="10"
                    max="100"
                    step="5"
                    class="range range-primary range-xs flex-1"
                    :value="currentCfg.glowIntensity ?? 55"
                    @input="patchStyle({ glowIntensity: Number(($event.target as HTMLInputElement).value) })"
                  />
                  <span class="font-mono w-8 text-right">{{ currentCfg.glowIntensity ?? 55 }}%</span>
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 3: Shape, Typography & Freeform CSS -->
          <div v-else class="space-y-3">
            <div class="space-y-1">
              <div class="flex items-center justify-between">
                <span class="opacity-75">{{ isZh ? '卡片圆角' : 'Corner Radius' }}</span>
                <span class="font-mono font-semibold">
                  {{ currentCfg.borderRadius !== undefined ? `${currentCfg.borderRadius}px` : (isZh ? '默认' : 'Auto') }}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="40"
                step="2"
                class="range range-primary range-xs"
                :value="currentCfg.borderRadius ?? 16"
                @input="patchStyle({ borderRadius: Number(($event.target as HTMLInputElement).value) })"
              />
            </div>

            <div class="space-y-1">
              <div class="flex items-center justify-between">
                <span class="opacity-75">{{ isZh ? '内边距松紧' : 'Padding Scale' }}</span>
                <span class="font-mono font-semibold">{{ currentCfg.paddingScale ?? 100 }}%</span>
              </div>
              <input
                type="range"
                min="60"
                max="150"
                step="5"
                class="range range-primary range-xs"
                :value="currentCfg.paddingScale ?? 100"
                @input="patchStyle({ paddingScale: Number(($event.target as HTMLInputElement).value) })"
              />
            </div>

            <div class="space-y-1.5">
              <div class="font-semibold opacity-75">{{ isZh ? '悬停交互动效' : 'Hover Animation' }}</div>
              <div class="grid grid-cols-5 gap-1">
                <button
                  v-for="he in hoverEffects"
                  :key="he.id"
                  type="button"
                  class="btn btn-xs px-1 border"
                  :class="
                    (currentCfg.hoverEffect || 'default') === he.id
                      ? 'btn-primary border-primary'
                      : 'btn-ghost border-base-content/10'
                  "
                  @click="patchStyle({ hoverEffect: he.id })"
                >
                  {{ isZh ? he.zh : he.en }}
                </button>
              </div>
            </div>

            <!-- Text & Accent Overrides -->
            <div class="grid grid-cols-2 gap-2 rounded-2xl border border-base-content/10 bg-base-200/45 p-2.5">
              <div class="flex items-center justify-between">
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="color"
                    class="color-circle h-5 w-5 border border-base-content/25"
                    :value="currentCfg.textColor || '#ffffff'"
                    @input="patchStyle({ textColor: ($event.target as HTMLInputElement).value })"
                  />
                  <span>{{ isZh ? '文字色' : 'Text' }}</span>
                </label>
                <button
                  v-if="currentCfg.textColor"
                  type="button"
                  class="btn btn-ghost btn-xs h-6 min-h-0 px-1 text-xs"
                  @click="patchStyle({ textColor: '' })"
                >
                  <X class="h-3 w-3" />
                </button>
              </div>
              <div class="flex items-center justify-between">
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="color"
                    class="color-circle h-5 w-5 border border-base-content/25"
                    :value="currentCfg.accentColor || '#4c78dd'"
                    @input="patchStyle({ accentColor: ($event.target as HTMLInputElement).value })"
                  />
                  <span>{{ isZh ? '局部强调' : 'Accent' }}</span>
                </label>
                <button
                  v-if="currentCfg.accentColor"
                  type="button"
                  class="btn btn-ghost btn-xs h-6 min-h-0 px-1 text-xs"
                  @click="patchStyle({ accentColor: '' })"
                >
                  <X class="h-3 w-3" />
                </button>
              </div>
            </div>

            <!-- Freeform Safe CSS Declarations -->
            <div class="space-y-1">
              <label class="flex items-center gap-1 font-semibold opacity-75">
                <SlidersHorizontal class="h-3 w-3" />
                <span>{{ isZh ? '自由 CSS 声明（高级）' : 'Custom CSS Declarations' }}</span>
              </label>
              <textarea
                rows="2"
                class="textarea textarea-bordered textarea-xs w-full font-mono text-xs"
                :placeholder="isZh ? '例：letter-spacing: 0.04em; opacity: 0.92;' : 'e.g. letter-spacing: 0.04em; opacity: 0.92;'"
                :value="currentCfg.customCss || ''"
                @input="patchStyle({ customCss: ($event.target as HTMLTextAreaElement).value })"
              />
            </div>
          </div>
        </div>

        <!-- Footer Actions: Copy / Paste / Reset -->
        <div class="flex items-center justify-between gap-1.5 border-t border-base-content/10 bg-base-200/40 px-3 py-2.5">
          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              class="btn btn-ghost btn-xs gap-1 px-2 whitespace-nowrap"
              :disabled="!hasActiveDiyStyle(currentCfg)"
              @click="copyCurrentStyle"
            >
              <Copy class="h-3.5 w-3.5 shrink-0" />
              <span>{{ isZh ? '复制' : 'Copy' }}</span>
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-xs gap-1 px-2 whitespace-nowrap"
              :disabled="!diyClipboard"
              @click="pasteClipboardStyle"
            >
              <ClipboardPaste class="h-3.5 w-3.5 shrink-0" />
              <span>{{ isZh ? '粘贴' : 'Paste' }}</span>
            </button>
          </div>
          <button
            type="button"
            class="btn btn-ghost btn-xs text-warning gap-1 px-2 whitespace-nowrap shrink-0"
            :disabled="!hasActiveDiyStyle(currentCfg)"
            @click="resetCurrentTarget"
          >
            <RotateCcw class="h-3.5 w-3.5 shrink-0" />
            <span>{{ t.diy.resetTarget }}</span>
          </button>
        </div>
      </aside>
    </template>
  </Teleport>
</template>
