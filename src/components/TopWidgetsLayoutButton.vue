<script setup lang="ts">
import {
  ChevronDown,
  Clock,
  Compass,
  Flame,
  History,
  LayoutDashboard,
  Layers,
  Pin,
  SlidersHorizontal,
} from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { computeFloatingStyle, observeResizeSafe, type FloatingStyle } from '../utils/floatingPosition'

const { settings, surfaceClass, t, getDiyStyleFor, getDiyHoverClassFor } = useNavigationStore()
const isZh = computed(() => settings.value.locale === 'zh')
const open = ref(false)
const anchorRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const panelPos = ref<FloatingStyle>({
  top: '72px',
  left: '12px',
  maxHeight: '82vh',
  maxWidth: 'calc(100vw - 24px)',
  visibility: 'hidden',
})
let panelRo: ResizeObserver | null = null

const topFixedHeightPx = computed(() =>
  Math.min(480, Math.max(130, Math.round(Number(settings.value.topRowFixedHeight) || 220))),
)

function updatePanelPos() {
  if (!open.value) return
  panelPos.value = computeFloatingStyle(anchorRef.value, panelRef.value, {
    preferAlign: 'end',
    preferSide: 'bottom',
    gap: 8,
    margin: 12,
  })
}

function toggleOpen() {
  open.value = !open.value
  if (open.value) {
    panelPos.value = { ...panelPos.value, visibility: 'hidden' }
    nextTick(() => {
      updatePanelPos()
      requestAnimationFrame(updatePanelPos)
    })
  }
}

watch(open, (isOpen) => {
  panelRo?.disconnect()
  panelRo = null
  if (isOpen) {
    nextTick(() => {
      updatePanelPos()
      if (panelRef.value) {
        panelRo = observeResizeSafe(panelRef.value, updatePanelPos)
      }
    })
  }
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) open.value = false
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', updatePanelPos, { passive: true })
  window.addEventListener('scroll', updatePanelPos, { passive: true })
})

onBeforeUnmount(() => {
  panelRo?.disconnect()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', updatePanelPos)
  window.removeEventListener('scroll', updatePanelPos)
})
</script>

<template>
  <div
    data-diy-id="quick-toolbar"
    data-diy-group="toolbar"
    :data-diy-label="isZh ? '快速访问顶栏' : 'Quick Access Bar'"
    :data-diy-group-label="isZh ? '工具栏' : 'Toolbar'"
    class="rounded-2xl border border-base-content/10 px-3 py-1.5 shadow-sm transition-all"
    :class="[surfaceClass, getDiyHoverClassFor('quick-toolbar', 'toolbar')]"
    :style="getDiyStyleFor('quick-toolbar', 'toolbar')"
  >
    <div class="flex items-center justify-between gap-2">
      <!-- Left: Compass Icon + Quick Access Title -->
      <div class="flex min-w-0 items-center gap-2">
        <Compass class="h-4 w-4 shrink-0 text-primary" />
        <span class="truncate text-sm font-semibold tracking-tight leading-normal">
          {{ isZh ? '快速访问' : 'Quick Access' }}
        </span>
      </div>

      <!-- Right: Widgets Layout Trigger -->
      <button
        ref="anchorRef"
        type="button"
        class="btn btn-xs h-7 gap-1.5 rounded-xl"
        :class="open ? 'btn-primary' : 'btn-ghost bg-base-200/75'"
        :title="isZh ? '上方组件排版与显隐设置' : 'Top widgets layout & visibility'"
        @click="toggleOpen"
      >
        <SlidersHorizontal class="h-3.5 w-3.5" />
        <span>{{ isZh ? '组件排版' : 'Widgets Layout' }}</span>
        <ChevronDown
          class="h-3 w-3 opacity-65 transition-transform"
          :class="{ 'rotate-180': open }"
        />
      </button>
    </div>

    <Teleport to="body">
      <div v-if="open" class="fixed inset-0 z-[58]" @click="open = false" />

      <div
        v-if="open"
        ref="panelRef"
        class="fixed z-[60] w-80 max-w-[calc(100vw-24px)] overflow-y-auto space-y-3 rounded-2xl border border-base-content/15 bg-base-100/98 p-3.5 text-xs text-base-content shadow-2xl backdrop-blur-2xl"
        :style="panelPos"
        @click.stop
      >
      <!-- Desktop Columns 2-5 -->
      <div class="space-y-1">
        <div class="flex items-center justify-between">
          <span class="font-medium opacity-80">
            {{ isZh ? '上方组件每行卡片（桌面 2–5）' : 'Top Widgets / Row (PC 2–5)' }}
          </span>
          <span class="font-mono font-semibold text-primary">{{ settings.topRowColsDesktop }}</span>
        </div>
        <div class="grid grid-cols-4 gap-1">
          <button
            v-for="n in [2, 3, 4, 5]"
            :key="`tw-pc-${n}`"
            type="button"
            class="btn btn-xs"
            :class="settings.topRowColsDesktop === n ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="settings.topRowColsDesktop = n"
          >
            {{ n }}
          </button>
        </div>
      </div>

      <!-- Mobile Columns 1-2 -->
      <div class="flex items-center justify-between gap-2">
        <span class="opacity-75">{{ isZh ? '手机端每行卡片（1–2）' : 'Mobile Cards / Row (1–2)' }}</span>
        <div class="grid grid-cols-2 gap-1 w-24">
          <button
            v-for="n in [1, 2]"
            :key="`tw-mob-${n}`"
            type="button"
            class="btn btn-xs"
            :class="settings.topRowColsMobile === n ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="settings.topRowColsMobile = n"
          >
            {{ n }}
          </button>
        </div>
      </div>

      <!-- Uniform Fixed Height -->
      <div class="border-t border-base-content/10 pt-2.5 space-y-2">
        <label class="flex cursor-pointer items-center justify-between gap-2">
          <div>
            <div class="font-medium">{{ isZh ? '组件卡片固定等高' : 'Uniform Fixed Height' }}</div>
            <div class="text-xs opacity-65">
              {{
                settings.topRowUniformHeight
                  ? isZh ? '开启：所有上方卡片保持相同高度' : 'ON: All top cards share equal height'
                  : isZh ? '关闭：按内容自适应高度' : 'OFF: Natural content height'
              }}
            </div>
          </div>
          <input
            v-model="settings.topRowUniformHeight"
            type="checkbox"
            class="toggle toggle-primary toggle-xs"
          />
        </label>

        <div v-if="settings.topRowUniformHeight" class="space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="opacity-75">{{ isZh ? '固定高度' : 'Fixed Height' }}</span>
            <span class="font-mono font-semibold text-primary">{{ topFixedHeightPx }}px</span>
          </div>
          <input
            v-model.number="settings.topRowFixedHeight"
            type="range"
            min="130"
            max="480"
            step="10"
            class="range range-primary range-xs w-full"
          />
          <div class="grid grid-cols-4 gap-1">
            <button
              v-for="h in [180, 220, 280, 340]"
              :key="h"
              type="button"
              class="btn btn-xs h-6 min-h-0 text-xs"
              :class="topFixedHeightPx === h ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
              @click="settings.topRowFixedHeight = h"
            >
              {{ h }}
            </button>
          </div>
        </div>
      </div>

      <!-- Quick Widget Visibility Toggles -->
      <div class="border-t border-base-content/10 pt-2.5 space-y-1.5">
        <div class="text-xs font-semibold opacity-70">
          {{ isZh ? '显示上方组件' : 'Visible Widgets' }}
        </div>
        <div class="grid grid-cols-2 gap-x-3 gap-y-2">
          <label class="flex cursor-pointer items-center justify-between gap-1.5">
            <span class="flex min-w-0 items-center gap-1.5">
              <Clock class="h-3.5 w-3.5 shrink-0 text-primary" />
              <span class="truncate">{{ t.sections.clockCalendar }}</span>
            </span>
            <input v-model="settings.showClockCalendar" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-1.5">
            <span class="flex min-w-0 items-center gap-1.5">
              <LayoutDashboard class="h-3.5 w-3.5 shrink-0 text-secondary" />
              <span class="truncate">{{ t.sections.boardCard }}</span>
            </span>
            <input v-model="settings.showBoardCard" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-1.5">
            <span class="flex min-w-0 items-center gap-1.5">
              <Compass class="h-3.5 w-3.5 shrink-0 text-info" />
              <span class="truncate">{{ t.sections.browserShortcuts }}</span>
            </span>
            <input v-model="settings.showBrowserShortcuts" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-1.5">
            <span class="flex min-w-0 items-center gap-1.5">
              <Pin class="h-3.5 w-3.5 shrink-0 text-primary" />
              <span class="truncate">{{ t.sections.pinned }}</span>
            </span>
            <input v-model="settings.showPinned" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-1.5">
            <span class="flex min-w-0 items-center gap-1.5">
              <Flame class="h-3.5 w-3.5 shrink-0 text-accent" />
              <span class="truncate">{{ t.sections.frequent }}</span>
            </span>
            <input v-model="settings.showFrequent" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
          </label>
          <label class="flex cursor-pointer items-center justify-between gap-1.5">
            <span class="flex min-w-0 items-center gap-1.5">
              <History class="h-3.5 w-3.5 shrink-0 text-secondary" />
              <span class="truncate">{{ t.sections.recent }}</span>
            </span>
            <input v-model="settings.showRecent" type="checkbox" class="toggle toggle-primary toggle-xs shrink-0" />
          </label>
        </div>

        <!-- Stack / Merge Frequent & Recent into One Flippable Card -->
        <label
          v-if="settings.showFrequent && settings.showRecent"
          class="flex cursor-pointer items-center justify-between gap-2 border-t border-base-content/10 pt-2"
        >
          <div class="flex min-w-0 items-start gap-1.5">
            <Layers class="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <div class="min-w-0">
              <div class="font-medium">
                {{ isZh ? '合并最常/最近访问为单卡' : 'Stack Frequent & Recent Card' }}
              </div>
              <div class="text-xs opacity-65">
                {{
                  settings.mergeFrequentRecentCard !== false
                    ? isZh ? '合并为单张叠卡，卡片内翻页切换' : 'Combined in 1 card with in-card flip'
                    : isZh ? '拆分为两张独立卡片显示' : 'Shown as two separate cards'
                }}
              </div>
            </div>
          </div>
          <input
            v-model="settings.mergeFrequentRecentCard"
            type="checkbox"
            class="toggle toggle-primary toggle-xs shrink-0"
          />
        </label>
      </div>
      </div>
    </Teleport>
  </div>
</template>
