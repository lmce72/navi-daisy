<script setup lang="ts">
import {
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Compass,
  Download,
  History,
  KeyRound,
  Pause,
  PenLine,
  Play,
  Plus,
  Puzzle,
  Settings,
} from 'lucide-vue-next'
import { type Component, computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { BrowserShortcutId } from '../types/navigation'
import { renderMarkdown, toggleMarkdownTask } from '../utils/markdown'
import AppIcon from './AppIcon.vue'
import BoardEditorModal from './BoardEditorModal.vue'

const {
  settings,
  surfaceClass,
  t,
  pushToast,
  boardDocs,
  activeBoardDoc,
  selectBoardDoc,
  stepBoardDoc,
  createBoardDoc,
  updateBoardDoc,
  getDiyStyleFor,
  getDiyHoverClassFor,
} = useNavigationStore()

const now = ref(new Date())
const calendarOpen = ref(false)
const viewYear = ref(now.value.getFullYear())
const viewMonth = ref(now.value.getMonth())

let timer: number | null = null

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer !== null) clearInterval(timer)
})

const timeText = computed(() => {
  const h = String(now.value.getHours()).padStart(2, '0')
  const m = String(now.value.getMinutes()).padStart(2, '0')
  const s = String(now.value.getSeconds()).padStart(2, '0')
  return `${h}:${m}:${s}`
})

const dateText = computed(() => {
  const loc = settings.value.locale === 'zh' ? 'zh-CN' : 'en-US'
  return new Intl.DateTimeFormat(loc, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(now.value)
})

const monthHeaderText = computed(() => {
  const loc = settings.value.locale === 'zh' ? 'zh-CN' : 'en-US'
  return new Intl.DateTimeFormat(loc, { year: 'numeric', month: 'long' }).format(
    new Date(viewYear.value, viewMonth.value, 1),
  )
})

interface CalendarCell {
  day: number
  inCurrentMonth: boolean
  isToday: boolean
  key: string
}

const calendarCells = computed<CalendarCell[]>(() => {
  const y = viewYear.value
  const m = viewMonth.value
  const firstDayOfWeek = new Date(y, m, 1).getDay()
  const daysInMonth = new Date(y, m + 1, 0).getDate()
  const daysInPrevMonth = new Date(y, m, 0).getDate()

  const todayY = now.value.getFullYear()
  const todayM = now.value.getMonth()
  const todayD = now.value.getDate()

  const cells: CalendarCell[] = []
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i
    cells.push({ day: d, inCurrentMonth: false, isToday: false, key: `prev-${d}` })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      inCurrentMonth: true,
      isToday: y === todayY && m === todayM && d === todayD,
      key: `cur-${d}`,
    })
  }
  const remaining = (7 - (cells.length % 7)) % 7
  for (let d = 1; d <= remaining; d++) {
    cells.push({ day: d, inCurrentMonth: false, isToday: false, key: `next-${d}` })
  }
  return cells
})

function prevMonth() {
  if (viewMonth.value === 0) {
    viewMonth.value = 11
    viewYear.value -= 1
  } else {
    viewMonth.value -= 1
  }
}

function nextMonth() {
  if (viewMonth.value === 11) {
    viewMonth.value = 0
    viewYear.value += 1
  } else {
    viewMonth.value += 1
  }
}

function goToday() {
  viewYear.value = now.value.getFullYear()
  viewMonth.value = now.value.getMonth()
}

// ============================================================================
// Browser Shortcuts Card
// ============================================================================
const resolvedScheme = computed<'chrome' | 'brave' | 'edge'>(() => {
  const pref = settings.value.browserScheme || 'auto'
  if (pref !== 'auto') return pref
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { brave?: unknown }
    if (nav.brave) return 'brave'
    if (/Edg\//i.test(navigator.userAgent)) return 'edge'
  }
  return 'chrome'
})

const SHORTCUT_DEFS: Array<{ id: BrowserShortcutId; icon: Component; path: Record<'chrome' | 'brave' | 'edge', string> }> = [
  {
    id: 'bookmarks',
    icon: Bookmark,
    path: { chrome: 'bookmarks', brave: 'bookmarks', edge: 'favorites' },
  },
  {
    id: 'history',
    icon: History,
    path: { chrome: 'history', brave: 'history', edge: 'history' },
  },
  {
    id: 'downloads',
    icon: Download,
    path: { chrome: 'downloads', brave: 'downloads', edge: 'downloads' },
  },
  {
    id: 'extensions',
    icon: Puzzle,
    path: { chrome: 'extensions', brave: 'extensions', edge: 'extensions' },
  },
  {
    id: 'settings',
    icon: Settings,
    path: { chrome: 'settings', brave: 'settings', edge: 'settings' },
  },
  {
    id: 'passwords',
    icon: KeyRound,
    path: {
      chrome: 'password-manager/passwords',
      brave: 'password-manager/passwords',
      edge: 'wallet/passwords',
    },
  },
  {
    id: 'devtools',
    icon: Code2,
    path: { chrome: 'inspect/#devices', brave: 'inspect/#devices', edge: 'inspect/#devices' },
  },
]

const enabledShortcuts = computed(() => {
  const flags = settings.value.browserShortcuts || {}
  return SHORTCUT_DEFS.filter((def) => flags[def.id] !== false).map((def) => ({
    ...def,
    url: `${resolvedScheme.value}://${def.path[resolvedScheme.value]}`,
  }))
})

async function openBrowserShortcut(url: string) {
  const chromeApi = (
    window as unknown as { chrome?: { tabs?: { create?: (opts: { url: string }) => void } } }
  ).chrome
  if (chromeApi?.tabs?.create) {
    chromeApi.tabs.create({ url })
    return
  }
  // In standard https:// pages, browsers block direct chrome:// navigation.
  // Copy the URL to clipboard with clear toast feedback so user can paste & go immediately.
  try {
    await navigator.clipboard.writeText(url)
    pushToast(`${t.value.sections.browserCopied}: ${url}`, 'info', false, 5000)
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

const boardEditorOpen = ref(false)
const boardHovered = ref(false)
const boardRenderedHtml = computed(() => renderMarkdown(activeBoardDoc.value?.markdown || ''))
const activeBoardIndex = computed(() => {
  const idx = boardDocs.value.findIndex((d) => d.id === activeBoardDoc.value?.id)
  return idx >= 0 ? idx : 0
})

let rotateTimer: number | null = null

function syncBoardRotateTimer() {
  if (rotateTimer !== null) {
    window.clearInterval(rotateTimer)
    rotateTimer = null
  }
  if (!settings.value.boardAutoRotate || boardDocs.value.length <= 1) return
  const intervalMs = Math.max(3, Number(settings.value.boardRotateInterval) || 8) * 1000
  rotateTimer = window.setInterval(() => {
    if (!boardHovered.value && !boardEditorOpen.value && !document.hidden) {
      stepBoardDoc(1)
    }
  }, intervalMs)
}

watch(
  [
    () => settings.value.boardAutoRotate,
    () => settings.value.boardRotateInterval,
    () => boardDocs.value.length,
  ],
  () => {
    syncBoardRotateTimer()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (rotateTimer !== null) window.clearInterval(rotateTimer)
})

function toggleBoardAutoRotate() {
  settings.value.boardAutoRotate = !settings.value.boardAutoRotate
}

function addNewBoardDocAndEdit() {
  createBoardDoc()
  boardEditorOpen.value = true
}

function onBoardCardClick(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target) {
    boardEditorOpen.value = true
    return
  }
  // Allow clicking links or header controls directly without opening editor
  if (target.closest('a') || target.closest('button')) return
  // Allow toggling task checkboxes directly on the board card
  const checkbox = target.closest('input[data-md-task]') as HTMLInputElement | null
  if (checkbox) {
    const idx = Number(checkbox.dataset.mdTask)
    if (!Number.isNaN(idx) && activeBoardDoc.value) {
      updateBoardDoc(activeBoardDoc.value.id, {
        markdown: toggleMarkdownTask(activeBoardDoc.value.markdown || '', idx),
      })
    }
    return
  }
  if (target.closest('label') && target.closest('label')?.querySelector('input[data-md-task]')) {
    return
  }
  boardEditorOpen.value = true
}

</script>

<template>
  <div
    v-if="settings.showClockCalendar || settings.showBoardCard || settings.showBrowserShortcuts"
    class="contents"
  >
    <!-- Card 1 (Left): Clock, Date & Floating Right-Aligned Calendar Popover -->
    <div
      v-if="settings.showClockCalendar"
      data-diy-id="widget-clock"
      data-diy-group="widgets"
      :data-diy-label="settings.locale === 'zh' ? '时钟与日历卡片' : 'Clock & Calendar Card'"
      :data-diy-group-label="settings.locale === 'zh' ? '顶部小组件卡片' : 'Top Widget Cards'"
      class="card relative overflow-visible border border-base-content/10 shadow-sm"
      :class="[surfaceClass, getDiyHoverClassFor('widget-clock', 'widgets')]"
      :style="getDiyStyleFor('widget-clock', 'widgets')"
    >
      <div class="card-body p-4">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 text-xs font-semibold opacity-70 mb-1">
            <Clock class="h-3.5 w-3.5 shrink-0 text-primary" />
            <span class="truncate">{{ t.sections.clockCalendar }}</span>
          </div>
          <div class="font-bold tracking-tight tabular-nums text-3xl sm:text-4xl leading-none">
            {{ timeText }}
          </div>
          <div class="mt-1.5 truncate text-xs opacity-75">
            {{ dateText }}
          </div>
        </div>

        <!-- Zero-footprint Floating Calendar Trigger (reveals on top-right button zone hover) -->
        <div
          class="absolute top-2.5 right-2.5 z-20 transition-opacity duration-150"
          :class="[
            { 'tooltip tooltip-left': settings.floatingIconLabels && !calendarOpen },
            calendarOpen
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100',
          ]"
          :data-tip="t.sections.clockCalendar"
        >
          <button
            type="button"
            class="btn btn-sm btn-circle border border-base-content/15 shadow-md backdrop-blur-xl"
            :class="calendarOpen ? 'btn-primary' : 'btn-ghost bg-base-100/92'"
            @click="calendarOpen = !calendarOpen"
          >
            <Calendar class="h-4 w-4" />
          </button>
        </div>
      </div>

      <!-- Floating Right-Side Monthly Calendar Popover (zero height stretch!) -->
      <div
        v-if="calendarOpen"
        class="fixed inset-0 z-20"
        @click="calendarOpen = false"
      />
      <div
        v-if="calendarOpen"
        class="absolute right-3 top-14 z-30 w-64 rounded-2xl border border-base-content/15 bg-base-100/95 p-3 shadow-2xl backdrop-blur-xl"
      >
        <div class="mb-2 flex items-center justify-between gap-2">
          <button type="button" class="btn btn-ghost btn-xs btn-square" @click="prevMonth">
            <ChevronLeft class="h-4 w-4" />
          </button>
          <button
            type="button"
            class="text-xs font-semibold hover:text-primary transition-colors"
            @click="goToday"
          >
            {{ monthHeaderText }}
          </button>
          <div class="flex items-center gap-1">
            <button type="button" class="btn btn-ghost btn-xs px-1.5 text-[11px]" @click="goToday">
              {{ t.sections.today }}
            </button>
            <button type="button" class="btn btn-ghost btn-xs btn-square" @click="nextMonth">
              <ChevronRight class="h-4 w-4" />
            </button>
          </div>
        </div>

        <div class="grid grid-cols-7 gap-1 text-center text-[11px] font-medium opacity-60 mb-1">
          <span v-for="wd in t.sections.weekdays" :key="wd">{{ wd }}</span>
        </div>

        <div class="grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
          <span
            v-for="cell in calendarCells"
            :key="cell.key"
            class="flex h-7 w-full items-center justify-center rounded-lg transition-colors"
            :class="[
              cell.isToday
                ? 'bg-primary text-primary-content font-bold shadow-xs'
                : cell.inCurrentMonth
                  ? 'hover:bg-base-content/10'
                  : 'opacity-30',
            ]"
          >
            {{ cell.day }}
          </span>
        </div>
      </div>
    </div>

    <!-- Card 2 (Middle): Multi-Doc Markdown Board Card with Auto-Rotate -->
    <div
      v-if="settings.showBoardCard"
      data-diy-id="widget-board"
      data-diy-group="widgets"
      :data-diy-label="settings.locale === 'zh' ? '个人看板卡片' : 'Personal Board Card'"
      :data-diy-group-label="settings.locale === 'zh' ? '顶部小组件卡片' : 'Top Widget Cards'"
      class="card group relative cursor-pointer border border-base-content/10 shadow-sm transition-colors hover:border-primary/40"
      :class="[surfaceClass, getDiyHoverClassFor('widget-board', 'widgets')]"
      :style="getDiyStyleFor('widget-board', 'widgets')"
      @mouseenter="boardHovered = true"
      @mouseleave="boardHovered = false"
      @click="onBoardCardClick"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex min-w-0 items-center">
          <h2 class="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            <AppIcon
              :name="activeBoardDoc?.icon || 'lucide:layout-dashboard'"
              size-class="h-3.5 w-3.5 text-primary shrink-0"
            />
            <span class="truncate">{{ activeBoardDoc?.title || t.sections.boardCard }}</span>
          </h2>
        </div>

        <!-- Zero-footprint Floating Action Pill (reveals only when hovering top-right button zone) -->
        <div
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 shadow-md backdrop-blur-xl transition-opacity duration-150 opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100"
          @click.stop
        >
          <template v-if="boardDocs.length > 1">
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :title="settings.locale === 'zh' ? '上一个文档' : 'Previous document'"
              @click.stop="stepBoardDoc(-1)"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </button>
            <span class="px-0.5 text-[11px] font-medium tabular-nums opacity-75">
              {{ activeBoardIndex + 1 }}/{{ boardDocs.length }}
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :title="settings.locale === 'zh' ? '下一个文档' : 'Next document'"
              @click.stop="stepBoardDoc(1)"
            >
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :class="settings.boardAutoRotate ? 'bg-primary/15 text-primary' : 'opacity-70 hover:opacity-100'"
              :title="
                settings.boardAutoRotate
                  ? settings.locale === 'zh'
                    ? `自动切换已开启（每 ${settings.boardRotateInterval || 8} 秒，悬停暂停）`
                    : `Auto-rotate ON (${settings.boardRotateInterval || 8}s, pauses on hover)`
                  : settings.locale === 'zh'
                    ? '开启卡片自动轮播切换'
                    : 'Enable auto-rotate'
              "
              @click.stop="toggleBoardAutoRotate"
            >
              <Pause v-if="settings.boardAutoRotate" class="h-3 w-3" />
              <Play v-else class="h-3 w-3" />
            </button>
          </template>

          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 opacity-75 hover:opacity-100"
            :title="settings.locale === 'zh' ? '新建看板文档' : 'New board document'"
            @click.stop="addNewBoardDocAndEdit"
          >
            <Plus class="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 opacity-75 hover:opacity-100"
            :title="t.sections.boardEdit"
            @click.stop="boardEditorOpen = true"
          >
            <PenLine class="h-3.5 w-3.5" />
          </button>
        </div>

        <Transition
          mode="out-in"
          enter-active-class="transition-all duration-200 ease-out"
          enter-from-class="opacity-0 translate-y-1"
          enter-to-class="opacity-100 translate-y-0"
          leave-active-class="transition-all duration-150 ease-in"
          leave-from-class="opacity-100 translate-y-0"
          leave-to-class="opacity-0 -translate-y-1"
        >
          <div :key="activeBoardDoc?.id || 'default'">
            <div
              v-if="boardRenderedHtml"
              class="md-board max-h-32 overflow-y-auto pr-1"
              v-html="boardRenderedHtml"
            />
            <div
              v-else
              class="flex min-h-14 items-center justify-center rounded-xl border border-dashed border-base-content/15 px-3 py-2 text-center text-xs opacity-60 transition-colors group-hover:border-primary/40 group-hover:opacity-85"
            >
              {{ t.sections.boardPlaceholder }}
            </div>
          </div>
        </Transition>

        <!-- Compact document switcher dots when multiple docs exist -->
        <div
          v-if="boardDocs.length > 1"
          class="mt-2 flex items-center justify-center gap-1.5"
        >
          <button
            v-for="doc in boardDocs"
            :key="doc.id"
            type="button"
            class="h-1.5 rounded-full transition-all"
            :class="
              doc.id === activeBoardDoc?.id
                ? 'w-5 bg-primary'
                : 'w-1.5 bg-base-content/25 hover:bg-base-content/50'
            "
            :title="doc.title || t.sections.boardCard"
            @click.stop="selectBoardDoc(doc.id)"
          />
        </div>
      </div>
    </div>

    <!-- Card 3 (Right): Browser Quick Shortcuts -->
    <div
      v-if="settings.showBrowserShortcuts"
      data-diy-id="widget-browser"
      data-diy-group="widgets"
      :data-diy-label="settings.locale === 'zh' ? '浏览器快捷卡片' : 'Browser Shortcuts Card'"
      :data-diy-group-label="settings.locale === 'zh' ? '顶部小组件卡片' : 'Top Widget Cards'"
      class="card border border-base-content/10 shadow-sm"
      :class="[surfaceClass, getDiyHoverClassFor('widget-browser', 'widgets')]"
      :style="getDiyStyleFor('widget-browser', 'widgets')"
    >
      <div class="card-body p-4">
        <div class="mb-2.5 flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-1.5 text-sm font-semibold">
            <Compass class="h-3.5 w-3.5 text-primary" />
            <span>{{ t.sections.browserShortcuts }}</span>
          </h2>
          <span class="badge badge-ghost badge-xs font-mono">{{ resolvedScheme }}://</span>
        </div>

        <div v-if="enabledShortcuts.length > 0" class="flex flex-wrap gap-2">
          <div
            v-for="sc in enabledShortcuts"
            :key="sc.id"
            :class="{ 'tooltip tooltip-top': settings.floatingIconLabels }"
            :data-tip="`${t.sections.browserItems[sc.id]} (${sc.url})`"
          >
            <button
              type="button"
              class="btn btn-sm border border-base-content/10 bg-base-200/60 font-normal hover:border-primary/45 hover:bg-primary/10"
              :class="
                settings.floatingIconLabels
                  ? 'btn-circle h-9 w-9'
                  : 'h-auto min-h-9 gap-1.5 rounded-full px-3.5 py-2'
              "
              @click="openBrowserShortcut(sc.url)"
            >
              <component :is="sc.icon" class="h-4 w-4 text-primary shrink-0" />
              <span v-if="!settings.floatingIconLabels" class="text-xs font-medium">
                {{ t.sections.browserItems[sc.id] }}
              </span>
            </button>
          </div>
        </div>
        <div v-else class="py-2 text-xs opacity-55">{{ t.sections.empty }}</div>
      </div>
    </div>
  </div>

  <BoardEditorModal v-if="boardEditorOpen" :open="boardEditorOpen" @close="boardEditorOpen = false" />
</template>
