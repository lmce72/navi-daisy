<script setup lang="ts">
import {
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Code2,
  Compass,
  Download,
  Flag,
  Globe,
  History,
  Hourglass,
  KeyRound,
  Pause,
  PenLine,
  Play,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  X,
} from 'lucide-vue-next'
import { type Component, computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { BrowserShortcutId, ClockStackModule, ClockTimezoneItem } from '../types/navigation'
import { computeFloatingStyle, type FloatingStyle } from '../utils/floatingPosition'
import { getLunarAlmanacInfo } from '../utils/lunarAlmanac'
import { renderMarkdown, toggleMarkdownTask } from '../utils/markdown'
import {
  type WeatherIconKind,
  type WeatherSnapshot,
  fetchWeatherForCity,
  formatTemp,
} from '../utils/weather'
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

const isZh = computed(() => settings.value.locale === 'zh')

// ============================================================================
// Card 1: Multi-Timezone Clock + Weather + Lunar Calendar + Stacked Modules
// ============================================================================
const now = ref(new Date())
const calendarOpen = ref(false)
const clockSettingsOpen = ref(false)
const viewYear = ref(now.value.getFullYear())
const viewMonth = ref(now.value.getMonth())
const selectedCalDate = ref<Date>(new Date())

const TIMEZONE_PRESETS: Array<{ labelZh: string; labelEn: string; timeZone: string }> = [
  { labelZh: '本地时间', labelEn: 'Local', timeZone: 'local' },
  { labelZh: '北京/上海', labelEn: 'Shanghai', timeZone: 'Asia/Shanghai' },
  { labelZh: '东京', labelEn: 'Tokyo', timeZone: 'Asia/Tokyo' },
  { labelZh: '新加坡', labelEn: 'Singapore', timeZone: 'Asia/Singapore' },
  { labelZh: '伦敦', labelEn: 'London', timeZone: 'Europe/London' },
  { labelZh: '巴黎', labelEn: 'Paris', timeZone: 'Europe/Paris' },
  { labelZh: '纽约', labelEn: 'New York', timeZone: 'America/New_York' },
  { labelZh: '洛杉矶', labelEn: 'Los Angeles', timeZone: 'America/Los_Angeles' },
  { labelZh: '悉尼', labelEn: 'Sydney', timeZone: 'Australia/Sydney' },
  { labelZh: 'UTC', labelEn: 'UTC', timeZone: 'UTC' },
]

const clockTimezones = computed<ClockTimezoneItem[]>(() => {
  const list = settings.value.clockTimezones
  if (Array.isArray(list) && list.length > 0) return list
  return [{ id: 'tz-local', label: isZh.value ? '本地时间' : 'Local', timeZone: 'local' }]
})

const stackModules = computed<ClockStackModule[]>(() =>
  Array.isArray(settings.value.clockStackModules) ? settings.value.clockStackModules : [],
)

type StackPage =
  | { kind: 'clock'; key: string; tz: ClockTimezoneItem }
  | { kind: 'stopwatch'; key: string }
  | { kind: 'countdown'; key: string }
  | { kind: 'weather'; key: string }

const clockStackPages = computed<StackPage[]>(() => {
  const pages: StackPage[] = clockTimezones.value.map((tz) => ({
    kind: 'clock',
    key: `clock-${tz.id}`,
    tz,
  }))
  for (const mod of stackModules.value) {
    pages.push({ kind: mod, key: `mod-${mod}` })
  }
  return pages
})

const activeClockStackIndex = ref(0)

watch(
  () => clockStackPages.value.length,
  (len) => {
    if (activeClockStackIndex.value >= len) {
      activeClockStackIndex.value = Math.max(0, len - 1)
    }
  },
)

const activeStackPage = computed<StackPage>(
  () => clockStackPages.value[activeClockStackIndex.value] ?? clockStackPages.value[0]!,
)

function stepClockStack(delta: number) {
  const len = clockStackPages.value.length
  if (len <= 1) return
  activeClockStackIndex.value = (activeClockStackIndex.value + delta + len) % len
}

function addTimezonePreset(preset: { labelZh: string; labelEn: string; timeZone: string }) {
  const existing = clockTimezones.value
  if (existing.some((z) => z.timeZone === preset.timeZone)) return
  settings.value.clockTimezones = [
    ...existing,
    {
      id: `tz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: isZh.value ? preset.labelZh : preset.labelEn,
      timeZone: preset.timeZone,
    },
  ]
}

function removeTimezone(id: string) {
  if (clockTimezones.value.length <= 1) return
  settings.value.clockTimezones = clockTimezones.value.filter((z) => z.id !== id)
}

function toggleStackModule(mod: ClockStackModule) {
  const cur = stackModules.value
  if (cur.includes(mod)) {
    settings.value.clockStackModules = cur.filter((m) => m !== mod)
  } else {
    settings.value.clockStackModules = [...cur, mod]
  }
}

function formatTimeForZone(date: Date, timeZone: string): { main: string; period: string } {
  const use24 = settings.value.clockUse24Hour !== false
  const showSec = settings.value.clockShowSeconds !== false
  const opts: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    ...(showSec ? { second: '2-digit' } : {}),
    hour12: !use24,
  }
  if (timeZone && timeZone !== 'local') {
    opts.timeZone = timeZone
  }
  try {
    const parts = new Intl.DateTimeFormat(isZh.value ? 'zh-CN' : 'en-US', opts).formatToParts(date)
    const period = parts.find((p) => p.type === 'dayPeriod')?.value || ''
    const main = parts
      .filter((p) => p.type !== 'dayPeriod')
      .map((p) => p.value)
      .join('')
      .trim()
    return { main, period }
  } catch {
    const h = String(date.getHours()).padStart(2, '0')
    const m = String(date.getMinutes()).padStart(2, '0')
    const s = String(date.getSeconds()).padStart(2, '0')
    return { main: showSec ? `${h}:${m}:${s}` : `${h}:${m}`, period: '' }
  }
}

function formatDateForZone(date: Date, timeZone: string): string {
  const loc = isZh.value ? 'zh-CN' : 'en-US'
  const opts: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }
  if (timeZone && timeZone !== 'local') {
    opts.timeZone = timeZone
  }
  try {
    return new Intl.DateTimeFormat(loc, opts).format(date)
  } catch {
    return date.toLocaleDateString(loc)
  }
}

function formatZoneOffsetTag(date: Date, timeZone: string): string {
  if (!timeZone || timeZone === 'local') return ''
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(date)
    return parts.find((p) => p.type === 'timeZoneName')?.value || ''
  } catch {
    return ''
  }
}

const activeClockDisplay = computed(() => {
  const page = activeStackPage.value
  const tz = page.kind === 'clock' ? page.tz : clockTimezones.value[0]!
  return {
    label: tz.label,
    offset: formatZoneOffsetTag(now.value, tz.timeZone),
    time: formatTimeForZone(now.value, tz.timeZone),
    date: formatDateForZone(now.value, tz.timeZone),
  }
})

// Weather state (Open-Meteo, cached 20m, only fetches when enabled or weather card stacked)
const weatherSnap = ref<WeatherSnapshot | null>(null)
const weatherLoading = ref(false)
const weatherCityDraft = ref(settings.value.clockWeatherCity || '')

const weatherEnabledAnywhere = computed(
  () => Boolean(settings.value.clockShowWeather) || stackModules.value.includes('weather'),
)

async function refreshWeather(force = false) {
  if (!weatherEnabledAnywhere.value) return
  weatherLoading.value = true
  try {
    const snap = await fetchWeatherForCity(settings.value.clockWeatherCity || '', force)
    if (snap) weatherSnap.value = snap
  } finally {
    weatherLoading.value = false
  }
}

function applyWeatherCity() {
  settings.value.clockWeatherCity = weatherCityDraft.value.trim()
  void refreshWeather(true)
}

watch(
  [weatherEnabledAnywhere, () => settings.value.clockWeatherCity],
  ([enabled]) => {
    if (enabled) void refreshWeather(false)
  },
  { immediate: true },
)

function weatherIconComponent(kind?: WeatherIconKind): Component {
  switch (kind) {
    case 'sun':
      return Sun
    case 'partly-cloudy':
      return CloudSun
    case 'cloud':
      return Cloud
    case 'fog':
      return CloudFog
    case 'rain':
      return CloudRain
    case 'snow':
      return CloudSnow
    case 'storm':
      return CloudLightning
    default:
      return CloudSun
  }
}

// ============================================================================
// Stacked Module: Stopwatch (秒表)
// ============================================================================
const swRunning = ref(false)
const swElapsedMs = ref(0)
const swLaps = ref<number[]>([])
let swStartAt = 0
let swRaf: number | null = null

function tickStopwatch() {
  if (!swRunning.value) return
  swElapsedMs.value = Date.now() - swStartAt
  swRaf = window.requestAnimationFrame(tickStopwatch)
}

function toggleStopwatch() {
  if (swRunning.value) {
    swRunning.value = false
    if (swRaf !== null) window.cancelAnimationFrame(swRaf)
    swRaf = null
  } else {
    swStartAt = Date.now() - swElapsedMs.value
    swRunning.value = true
    tickStopwatch()
  }
}

function recordLap() {
  if (swElapsedMs.value <= 0) return
  swLaps.value = [swElapsedMs.value, ...swLaps.value].slice(0, 4)
}

function resetStopwatch() {
  swRunning.value = false
  if (swRaf !== null) window.cancelAnimationFrame(swRaf)
  swRaf = null
  swElapsedMs.value = 0
  swLaps.value = []
}

function formatStopwatch(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0')
  const s = String(totalSec % 60).padStart(2, '0')
  const cs = String(Math.floor((ms % 1000) / 10)).padStart(2, '0')
  return `${m}:${s}.${cs}`
}

// ============================================================================
// Stacked Module: Countdown / Pomodoro (倒计时)
// ============================================================================
const cdTotalSec = ref(25 * 60)
const cdRemainSec = ref(25 * 60)
const cdRunning = ref(false)
const cdCustomMin = ref('10')
let cdInterval: number | null = null

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(660, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18)
    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.6)
  } catch {
    // ignore audio block
  }
}

function setCountdownMinutes(mins: number) {
  const clamped = Math.min(180, Math.max(1, Math.round(mins)))
  cdRunning.value = false
  if (cdInterval !== null) {
    window.clearInterval(cdInterval)
    cdInterval = null
  }
  cdTotalSec.value = clamped * 60
  cdRemainSec.value = clamped * 60
}

function toggleCountdown() {
  if (cdRunning.value) {
    cdRunning.value = false
    if (cdInterval !== null) {
      window.clearInterval(cdInterval)
      cdInterval = null
    }
    return
  }
  if (cdRemainSec.value <= 0) {
    cdRemainSec.value = cdTotalSec.value
  }
  cdRunning.value = true
  cdInterval = window.setInterval(() => {
    if (cdRemainSec.value <= 1) {
      cdRemainSec.value = 0
      cdRunning.value = false
      if (cdInterval !== null) {
        window.clearInterval(cdInterval)
        cdInterval = null
      }
      playGentleChime()
      pushToast(isZh.value ? '倒计时结束！' : 'Countdown finished!', 'success')
    } else {
      cdRemainSec.value -= 1
    }
  }, 1000)
}

function resetCountdown() {
  cdRunning.value = false
  if (cdInterval !== null) {
    window.clearInterval(cdInterval)
    cdInterval = null
  }
  cdRemainSec.value = cdTotalSec.value
}

const cdFormatted = computed(() => {
  const m = String(Math.floor(cdRemainSec.value / 60)).padStart(2, '0')
  const s = String(cdRemainSec.value % 60).padStart(2, '0')
  return `${m}:${s}`
})

const cdProgress = computed(() => {
  if (cdTotalSec.value <= 0) return 0
  return Math.round(((cdTotalSec.value - cdRemainSec.value) / cdTotalSec.value) * 100)
})

let timer: number | null = null

const clockCardRef = ref<HTMLElement | null>(null)
const clockTriggerEl = ref<HTMLElement | null>(null)
const calendarPanelRef = ref<HTMLElement | null>(null)
const clockSettingsPanelRef = ref<HTMLElement | null>(null)
const clockPopoverPos = ref<FloatingStyle>({
  top: '72px',
  left: '12px',
  maxHeight: '82vh',
  visibility: 'hidden',
})
let clockPopoverRo: ResizeObserver | null = null

function syncOpenPopoverPos() {
  const panelEl = calendarOpen.value
    ? calendarPanelRef.value
    : clockSettingsOpen.value
      ? clockSettingsPanelRef.value
      : null
  if (!panelEl) return
  const anchorEl =
    clockTriggerEl.value && clockTriggerEl.value.isConnected
      ? clockTriggerEl.value
      : clockCardRef.value
  clockPopoverPos.value = computeFloatingStyle(anchorEl, panelEl, {
    preferAlign: 'end',
    preferSide: 'bottom',
    gap: 8,
    margin: 12,
  })
}

function toggleCalendarPopover(e?: MouseEvent) {
  clockSettingsOpen.value = false
  calendarOpen.value = !calendarOpen.value
  if (calendarOpen.value) {
    clockTriggerEl.value = (e?.currentTarget as HTMLElement | null) || clockCardRef.value
    clockPopoverPos.value = { ...clockPopoverPos.value, visibility: 'hidden' }
  }
}

function toggleClockSettingsPopover(e?: MouseEvent) {
  calendarOpen.value = false
  clockSettingsOpen.value = !clockSettingsOpen.value
  if (clockSettingsOpen.value) {
    weatherCityDraft.value = settings.value.clockWeatherCity || ''
    clockTriggerEl.value = (e?.currentTarget as HTMLElement | null) || clockCardRef.value
    clockPopoverPos.value = { ...clockPopoverPos.value, visibility: 'hidden' }
  }
}

watch([calendarOpen, clockSettingsOpen], ([calOpen, setOpen]) => {
  clockPopoverRo?.disconnect()
  if (calOpen || setOpen) {
    nextTick(() => {
      syncOpenPopoverPos()
      requestAnimationFrame(syncOpenPopoverPos)
      const panelEl = calOpen ? calendarPanelRef.value : clockSettingsPanelRef.value
      if (typeof ResizeObserver !== 'undefined' && panelEl) {
        clockPopoverRo = new ResizeObserver(syncOpenPopoverPos)
        clockPopoverRo.observe(panelEl)
      }
    })
  }
})

const browserSettingsOpen = ref(false)
const browserTriggerEl = ref<HTMLElement | null>(null)
const browserPanelRef = ref<HTMLElement | null>(null)
const browserPopoverPos = ref<FloatingStyle>({
  top: '72px',
  left: '12px',
  maxHeight: '82vh',
  visibility: 'hidden',
})
let browserPopoverRo: ResizeObserver | null = null

function syncBrowserPopoverPos() {
  if (!browserSettingsOpen.value || !browserPanelRef.value) return
  browserPopoverPos.value = computeFloatingStyle(browserTriggerEl.value, browserPanelRef.value, {
    preferAlign: 'end',
    preferSide: 'bottom',
    gap: 8,
    margin: 12,
  })
}

function toggleBrowserSettings(e: MouseEvent) {
  browserSettingsOpen.value = !browserSettingsOpen.value
  if (browserSettingsOpen.value) {
    browserTriggerEl.value = (e.currentTarget as HTMLElement | null) || null
    browserPopoverPos.value = { ...browserPopoverPos.value, visibility: 'hidden' }
  }
}

watch(browserSettingsOpen, (isOpen) => {
  browserPopoverRo?.disconnect()
  if (isOpen) {
    nextTick(() => {
      syncBrowserPopoverPos()
      requestAnimationFrame(syncBrowserPopoverPos)
      if (typeof ResizeObserver !== 'undefined' && browserPanelRef.value) {
        browserPopoverRo = new ResizeObserver(syncBrowserPopoverPos)
        browserPopoverRo.observe(browserPanelRef.value)
      }
    })
  }
})

function onClockEscape(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    if (calendarOpen.value) calendarOpen.value = false
    if (clockSettingsOpen.value) clockSettingsOpen.value = false
    if (browserSettingsOpen.value) browserSettingsOpen.value = false
  }
}

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = new Date()
  }, 1000)
  window.addEventListener('resize', syncOpenPopoverPos, { passive: true })
  window.addEventListener('scroll', syncOpenPopoverPos, { passive: true })
  window.addEventListener('resize', syncBrowserPopoverPos, { passive: true })
  window.addEventListener('scroll', syncBrowserPopoverPos, { passive: true })
  window.addEventListener('keydown', onClockEscape)
})

onBeforeUnmount(() => {
  clockPopoverRo?.disconnect()
  browserPopoverRo?.disconnect()
  if (timer !== null) clearInterval(timer)
  if (swRaf !== null) window.cancelAnimationFrame(swRaf)
  if (cdInterval !== null) window.clearInterval(cdInterval)
  window.removeEventListener('resize', syncOpenPopoverPos)
  window.removeEventListener('scroll', syncOpenPopoverPos)
  window.removeEventListener('resize', syncBrowserPopoverPos)
  window.removeEventListener('scroll', syncBrowserPopoverPos)
  window.removeEventListener('keydown', onClockEscape)
})

// ============================================================================
// Monthly Calendar + Lunar Almanac + Today Highlights
// ============================================================================
const monthHeaderText = computed(() => {
  const loc = isZh.value ? 'zh-CN' : 'en-US'
  return new Intl.DateTimeFormat(loc, { year: 'numeric', month: 'long' }).format(
    new Date(viewYear.value, viewMonth.value, 1),
  )
})

interface CalendarCell {
  date: Date
  day: number
  lunarShort: string
  hasFestival: boolean
  inCurrentMonth: boolean
  isToday: boolean
  isSelected: boolean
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

  const selY = selectedCalDate.value.getFullYear()
  const selM = selectedCalDate.value.getMonth()
  const selD = selectedCalDate.value.getDate()

  const showLunar = settings.value.clockShowLunarAlmanac !== false
  const cells: CalendarCell[] = []

  const pushCell = (dt: Date, inCur: boolean, prefix: string) => {
    const info = showLunar ? getLunarAlmanacInfo(dt) : null
    cells.push({
      date: dt,
      day: dt.getDate(),
      lunarShort: info?.lunarDayShort || '',
      hasFestival: Boolean(info?.festival),
      inCurrentMonth: inCur,
      isToday: dt.getFullYear() === todayY && dt.getMonth() === todayM && dt.getDate() === todayD,
      isSelected: dt.getFullYear() === selY && dt.getMonth() === selM && dt.getDate() === selD,
      key: `${prefix}-${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`,
    })
  }

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    pushCell(new Date(y, m - 1, daysInPrevMonth - i), false, 'prev')
  }
  for (let d = 1; d <= daysInMonth; d++) {
    pushCell(new Date(y, m, d), true, 'cur')
  }
  const remaining = (7 - (cells.length % 7)) % 7
  for (let d = 1; d <= remaining; d++) {
    pushCell(new Date(y, m + 1, d), false, 'next')
  }
  return cells
})

const selectedAlmanac = computed(() => getLunarAlmanacInfo(selectedCalDate.value))

function selectCalendarCell(cell: CalendarCell) {
  selectedCalDate.value = cell.date
  if (!cell.inCurrentMonth) {
    viewYear.value = cell.date.getFullYear()
    viewMonth.value = cell.date.getMonth()
  }
}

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
  const today = new Date()
  viewYear.value = today.getFullYear()
  viewMonth.value = today.getMonth()
  selectedCalDate.value = today
}

// ============================================================================
// Card 3: Browser Shortcuts Card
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
  { id: 'bookmarks', icon: Bookmark, path: { chrome: 'bookmarks', brave: 'bookmarks', edge: 'favorites' } },
  { id: 'history', icon: History, path: { chrome: 'history', brave: 'history', edge: 'history' } },
  { id: 'downloads', icon: Download, path: { chrome: 'downloads', brave: 'downloads', edge: 'downloads' } },
  { id: 'extensions', icon: Puzzle, path: { chrome: 'extensions', brave: 'extensions', edge: 'extensions' } },
  { id: 'settings', icon: Settings, path: { chrome: 'settings', brave: 'settings', edge: 'settings' } },
  {
    id: 'passwords',
    icon: KeyRound,
    path: { chrome: 'password-manager/passwords', brave: 'password-manager/passwords', edge: 'wallet/passwords' },
  },
  { id: 'devtools', icon: Code2, path: { chrome: 'inspect/#devices', brave: 'inspect/#devices', edge: 'inspect/#devices' } },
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
  try {
    await navigator.clipboard.writeText(url)
    pushToast(`${t.value.sections.browserCopied}: ${url}`, 'info', false, 5000)
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

// ============================================================================
// Card 2: Multi-Doc Personal Board + Auto-Rotate
// ============================================================================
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
  if (target.closest('a') || target.closest('button')) return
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
    <!-- Card 1 (Left): Super Stackable Clock / Stopwatch / Countdown / Weather + Lunar Calendar -->
    <div
      v-if="settings.showClockCalendar"
      ref="clockCardRef"
      data-diy-id="widget-clock"
      data-diy-group="widgets"
      :data-diy-label="isZh ? '时钟与日历卡片' : 'Clock & Calendar Card'"
      :data-diy-group-label="isZh ? '顶部小组件卡片' : 'Top Widget Cards'"
      class="card relative overflow-visible border border-base-content/10 shadow-sm hover:z-10"
      :class="[
        surfaceClass,
        getDiyHoverClassFor('widget-clock', 'widgets'),
      ]"
      :style="getDiyStyleFor('widget-clock', 'widgets')"
    >
      <div class="card-body p-4 flex flex-col justify-between">
        <!-- Zero-footprint Top-Right Floating Pill (reveals on top-right button zone hover) -->
        <div
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 text-xs shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            calendarOpen || clockSettingsOpen
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
          <template v-if="clockStackPages.length > 1">
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :title="isZh ? '上一张卡片' : 'Previous card'"
              @click="stepClockStack(-1)"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </button>
            <span class="px-1 text-xs font-medium tabular-nums opacity-85">
              {{ activeClockStackIndex + 1 }}/{{ clockStackPages.length }}
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :title="isZh ? '下一张卡片' : 'Next card'"
              @click="stepClockStack(1)"
            >
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </template>

          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :class="calendarOpen ? 'bg-primary/15 text-primary' : 'opacity-75 hover:opacity-100'"
            :title="t.sections.clockCalendar"
            @click.stop="toggleCalendarPopover($event)"
          >
            <Calendar class="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :class="clockSettingsOpen ? 'bg-primary/15 text-primary' : 'opacity-75 hover:opacity-100'"
            :title="isZh ? '时钟、天气与叠卡设置' : 'Clock, Weather & Stack Settings'"
            @click.stop="toggleClockSettingsPopover($event)"
          >
            <SlidersHorizontal class="h-3.5 w-3.5" />
          </button>
        </div>

        <!-- Stack Page Body -->
        <Transition
          mode="out-in"
          enter-active-class="transition-all duration-180 ease-out"
          enter-from-class="opacity-0 translate-y-1"
          enter-to-class="opacity-100 translate-y-0"
          leave-active-class="transition-all duration-130 ease-in"
          leave-from-class="opacity-100 translate-y-0"
          leave-to-class="opacity-0 -translate-y-1"
        >
          <!-- PAGE TYPE A: World / Local Clock -->
          <div v-if="activeStackPage.kind === 'clock'" :key="activeStackPage.key" class="min-w-0">
            <div class="mb-1 flex items-center gap-1.5 text-xs font-semibold opacity-80">
              <Globe v-if="activeStackPage.tz.timeZone !== 'local'" class="h-3.5 w-3.5 shrink-0 text-primary" />
              <Clock v-else class="h-3.5 w-3.5 shrink-0 text-primary" />
              <span class="truncate">{{ activeClockDisplay.label }}</span>
              <span
                v-if="activeClockDisplay.offset"
                class="badge badge-ghost badge-sm shrink-0 font-mono text-xs"
              >
                {{ activeClockDisplay.offset }}
              </span>
            </div>

            <div class="flex items-baseline gap-1.5">
              <span class="font-bold tracking-tight tabular-nums text-3xl sm:text-4xl leading-none">
                {{ activeClockDisplay.time.main }}
              </span>
              <span
                v-if="activeClockDisplay.time.period"
                class="text-xs font-semibold uppercase tracking-wide text-primary"
              >
                {{ activeClockDisplay.time.period }}
              </span>
            </div>

            <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs opacity-80">
              <span class="truncate">{{ activeClockDisplay.date }}</span>
              <span
                v-if="settings.clockShowWeather && weatherSnap"
                class="inline-flex shrink-0 items-center gap-1 rounded-full bg-base-200/70 px-2.5 py-0.5 text-xs font-medium"
                :title="`${weatherSnap.city} · ${isZh ? weatherSnap.labelZh : weatherSnap.labelEn}`"
              >
                <component :is="weatherIconComponent(weatherSnap.icon)" class="h-3.5 w-3.5 text-primary" />
                <span>{{ formatTemp(weatherSnap.tempC, settings.clockWeatherUnit || 'c') }}</span>
                <span class="opacity-80">{{ isZh ? weatherSnap.labelZh : weatherSnap.labelEn }}</span>
              </span>
            </div>
          </div>

          <!-- PAGE TYPE B: Stopwatch (秒表) -->
          <div v-else-if="activeStackPage.kind === 'stopwatch'" key="mod-stopwatch" class="min-w-0 space-y-2">
            <div class="flex items-center gap-1.5 text-xs font-semibold opacity-80">
              <Timer class="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>{{ isZh ? '秒表' : 'Stopwatch' }}</span>
            </div>
            <div class="font-bold tracking-tight tabular-nums text-3xl leading-none">
              {{ formatStopwatch(swElapsedMs) }}
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                class="btn btn-xs rounded-full gap-1"
                :class="swRunning ? 'btn-warning' : 'btn-primary'"
                @click="toggleStopwatch"
              >
                <Pause v-if="swRunning" class="h-3 w-3" />
                <Play v-else class="h-3 w-3" />
                <span>{{ swRunning ? (isZh ? '暂停' : 'Pause') : (isZh ? '开始' : 'Start') }}</span>
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs rounded-full bg-base-200/70 gap-1"
                :disabled="swElapsedMs <= 0"
                @click="recordLap"
              >
                <Flag class="h-3 w-3" />
                <span>{{ isZh ? '计次' : 'Lap' }}</span>
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                :disabled="swElapsedMs <= 0 && swLaps.length === 0"
                :title="isZh ? '重置' : 'Reset'"
                @click="resetStopwatch"
              >
                <RotateCcw class="h-3 w-3" />
              </button>
            </div>
            <div v-if="swLaps.length > 0" class="flex flex-wrap gap-1 pt-0.5 text-xs font-mono opacity-80">
              <span
                v-for="(lap, idx) in swLaps"
                :key="`${lap}-${idx}`"
                class="badge badge-ghost badge-sm"
              >
                #{{ swLaps.length - idx }} {{ formatStopwatch(lap) }}
              </span>
            </div>
          </div>

          <!-- PAGE TYPE C: Countdown / Pomodoro (倒计时) -->
          <div v-else-if="activeStackPage.kind === 'countdown'" key="mod-countdown" class="min-w-0 space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs font-semibold opacity-80">
              <span class="flex items-center gap-1.5">
                <Hourglass class="h-3.5 w-3.5 shrink-0 text-secondary" />
                <span>{{ isZh ? '倒计时' : 'Countdown' }}</span>
              </span>
              <div class="flex items-center gap-1">
                <button
                  v-for="m in [1, 5, 15, 25]"
                  :key="m"
                  type="button"
                  class="badge badge-sm cursor-pointer"
                  :class="cdTotalSec === m * 60 ? 'badge-primary' : 'badge-ghost'"
                  @click="setCountdownMinutes(m)"
                >
                  {{ m }}m
                </button>
              </div>
            </div>
            <div class="flex items-center gap-3">
              <span class="font-bold tracking-tight tabular-nums text-3xl leading-none">
                {{ cdFormatted }}
              </span>
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="btn btn-xs rounded-full gap-1"
                  :class="cdRunning ? 'btn-warning' : 'btn-primary'"
                  @click="toggleCountdown"
                >
                  <Pause v-if="cdRunning" class="h-3 w-3" />
                  <Play v-else class="h-3 w-3" />
                  <span>{{ cdRunning ? (isZh ? '暂停' : 'Pause') : (isZh ? '开始' : 'Start') }}</span>
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
                  :title="isZh ? '重置' : 'Reset'"
                  @click="resetCountdown"
                >
                  <RotateCcw class="h-3 w-3" />
                </button>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <progress class="progress progress-primary h-1.5 flex-1" :value="cdProgress" max="100" />
              <div class="flex items-center gap-1">
                <input
                  v-model="cdCustomMin"
                  type="number"
                  min="1"
                  max="180"
                  class="input input-bordered input-xs h-6 w-14 px-1.5 text-center text-xs"
                  @keydown.enter="setCountdownMinutes(Number(cdCustomMin) || 10)"
                />
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-6 min-h-0 px-2 text-xs"
                  @click="setCountdownMinutes(Number(cdCustomMin) || 10)"
                >
                  {{ isZh ? '设分' : 'Set' }}
                </button>
              </div>
            </div>
          </div>

          <!-- PAGE TYPE D: Stacked Weather Detail Card (天气详情叠卡) -->
          <div v-else key="mod-weather" class="min-w-0 space-y-2">
            <div class="flex items-center gap-1.5 text-xs font-semibold opacity-80">
              <component :is="weatherIconComponent(weatherSnap?.icon)" class="h-3.5 w-3.5 shrink-0 text-primary" />
              <span class="truncate">
                {{ weatherSnap?.city || settings.clockWeatherCity || (isZh ? '实时天气' : 'Weather') }}
              </span>
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 opacity-75 hover:opacity-100"
                :title="isZh ? '刷新天气' : 'Refresh weather'"
                @click="refreshWeather(true)"
              >
                <RefreshCw class="h-3 w-3" :class="{ 'animate-spin': weatherLoading }" />
              </button>
            </div>

            <div v-if="weatherSnap" class="space-y-1.5">
              <div class="flex items-baseline justify-between gap-2">
                <div class="flex items-baseline gap-2">
                  <span class="text-3xl font-bold tabular-nums leading-none">
                    {{ formatTemp(weatherSnap.tempC, settings.clockWeatherUnit || 'c') }}
                  </span>
                  <span class="text-xs font-medium opacity-85">
                    {{ isZh ? weatherSnap.labelZh : weatherSnap.labelEn }}
                  </span>
                </div>
                <span class="text-xs opacity-70 tabular-nums">
                  {{ isZh ? '湿度' : 'Hum' }} {{ weatherSnap.humidity }}% · {{ weatherSnap.windKmh }}km/h
                </span>
              </div>

              <div v-if="weatherSnap.daily.length > 0" class="grid grid-cols-3 gap-1.5 pt-0.5 text-xs">
                <div
                  v-for="d in weatherSnap.daily"
                  :key="d.date"
                  class="flex items-center justify-between rounded-lg bg-base-200/60 px-2 py-1"
                >
                  <span class="opacity-75">{{ d.date.slice(5) }}</span>
                  <component :is="weatherIconComponent(d.icon)" class="h-3.5 w-3.5 text-primary" />
                  <span class="font-mono">
                    {{ formatTemp(d.minC, settings.clockWeatherUnit || 'c').replace(/°[CF]/, '') }}/{{ formatTemp(d.maxC, settings.clockWeatherUnit || 'c') }}
                  </span>
                </div>
              </div>
            </div>
            <div v-else class="py-2 text-xs opacity-65">
              {{ weatherLoading ? (isZh ? '正在获取实时天气…' : 'Loading weather…') : (isZh ? '点击右上设置配置城市' : 'Configure city in settings') }}
            </div>
          </div>
        </Transition>

        <!-- Stack Pagination Dots when multiple pages exist -->
        <div
          v-if="clockStackPages.length > 1"
          class="mt-2 flex items-center justify-center gap-1.5"
        >
          <button
            v-for="(pg, idx) in clockStackPages"
            :key="pg.key"
            type="button"
            class="h-1.5 rounded-full transition-all"
            :class="
              idx === activeClockStackIndex
                ? 'w-5 bg-primary'
                : 'w-1.5 bg-base-content/25 hover:bg-base-content/50'
            "
            :title="
              pg.kind === 'clock'
                ? pg.tz.label
                : pg.kind === 'stopwatch'
                  ? isZh ? '秒表' : 'Stopwatch'
                  : pg.kind === 'countdown'
                    ? isZh ? '倒计时' : 'Countdown'
                    : isZh ? '天气' : 'Weather'
            "
            @click="activeClockStackIndex = idx"
          />
        </div>
      </div>

      <!-- Teleported Monthly Calendar + Lunar Almanac + Today Highlights Popover -->
      <Teleport to="body">
        <div
          v-if="calendarOpen"
          class="fixed inset-0 z-[58]"
          @click="calendarOpen = false"
        />
        <div
          v-if="calendarOpen"
          ref="calendarPanelRef"
          class="fixed z-[60] w-[23.5rem] max-w-[calc(100vw-24px)] overflow-y-auto space-y-3 rounded-2xl border border-base-content/15 bg-base-100/98 p-4 text-base-content shadow-2xl backdrop-blur-2xl"
          :style="clockPopoverPos"
          @click.stop
        >
          <div class="flex items-center justify-between gap-2">
            <button type="button" class="btn btn-ghost btn-xs btn-square" @click="prevMonth">
              <ChevronLeft class="h-4 w-4" />
            </button>
            <button
              type="button"
              class="text-sm font-bold hover:text-primary transition-colors"
              @click="goToday"
            >
              {{ monthHeaderText }}
            </button>
            <div class="flex items-center gap-1">
              <button type="button" class="btn btn-ghost btn-xs px-2 text-xs" @click="goToday">
                {{ t.sections.today }}
              </button>
              <button type="button" class="btn btn-ghost btn-xs btn-square" @click="nextMonth">
                <ChevronRight class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div class="grid grid-cols-7 gap-1 text-center text-xs font-medium opacity-70">
            <span v-for="wd in t.sections.weekdays" :key="wd">{{ wd }}</span>
          </div>

          <div class="grid grid-cols-7 gap-1 text-center tabular-nums">
            <button
              v-for="cell in calendarCells"
              :key="cell.key"
              type="button"
              class="flex flex-col items-center justify-center rounded-lg py-1.5 transition-colors"
              :class="[
                cell.isToday
                  ? 'bg-primary text-primary-content font-bold shadow-xs'
                  : cell.isSelected
                    ? 'bg-primary/20 text-primary font-semibold ring-1 ring-primary/50'
                    : cell.inCurrentMonth
                      ? 'hover:bg-base-content/10'
                      : 'opacity-35 hover:opacity-65',
              ]"
              @click="selectCalendarCell(cell)"
            >
              <span class="text-sm leading-tight">{{ cell.day }}</span>
              <span
                v-if="settings.clockShowLunarAlmanac !== false && cell.lunarShort"
                class="text-[0.6875rem] leading-snug truncate max-w-full px-0.5 mt-0.5"
                :class="cell.hasFestival && !cell.isToday ? 'text-primary font-semibold' : 'opacity-75'"
              >
                {{ cell.lunarShort }}
              </span>
            </button>
          </div>

          <!-- Optional Lunar Almanac & Yi/Ji (宜忌) -->
          <div
            v-if="settings.clockShowLunarAlmanac !== false"
            class="space-y-2 rounded-xl border border-base-content/10 bg-base-200/55 p-3 text-xs"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-semibold">
                {{ selectedAlmanac.lunarYearText }} · {{ selectedAlmanac.lunarDateText }}
              </span>
              <span v-if="selectedAlmanac.festival" class="badge badge-primary badge-soft badge-sm">
                {{ selectedAlmanac.festival }}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <span class="badge badge-success badge-soft badge-sm font-bold">宜</span>
              <span
                v-for="item in selectedAlmanac.yi"
                :key="`yi-${item}`"
                class="opacity-90"
              >
                {{ item }}
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <span class="badge badge-error badge-soft badge-sm font-bold">忌</span>
              <span
                v-for="item in selectedAlmanac.ji"
                :key="`ji-${item}`"
                class="opacity-80"
              >
                {{ item }}
              </span>
            </div>
          </div>

          <!-- Optional Today's Highlights & Year Progress -->
          <div
            v-if="settings.clockShowDayHighlights !== false"
            class="space-y-2 rounded-xl border border-base-content/10 bg-base-200/45 p-3 text-xs"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="flex items-center gap-1.5 font-medium opacity-85">
                <Sparkles class="h-3.5 w-3.5 text-primary shrink-0" />
                {{
                  isZh
                    ? `第 ${selectedAlmanac.weekOfYear} 周 · 今年第 ${selectedAlmanac.dayOfYear}/${selectedAlmanac.daysInYear} 天`
                    : `Week ${selectedAlmanac.weekOfYear} · Day ${selectedAlmanac.dayOfYear}/${selectedAlmanac.daysInYear}`
                }}
              </span>
              <span class="font-mono font-semibold text-primary">{{ selectedAlmanac.yearProgressPercent }}%</span>
            </div>
            <progress class="progress progress-primary h-1.5 w-full" :value="selectedAlmanac.yearProgressPercent" max="100" />
            <div class="flex items-center justify-between opacity-75">
              <span>
                {{
                  selectedAlmanac.daysToWeekend === 0
                    ? isZh ? '今天是周末' : 'Weekend!'
                    : isZh ? `距离周末还有 ${selectedAlmanac.daysToWeekend} 天` : `${selectedAlmanac.daysToWeekend}d to weekend`
                }}
              </span>
              <span>
                {{ isZh ? `距新年 ${selectedAlmanac.daysToNewYear} 天` : `${selectedAlmanac.daysToNewYear}d to New Year` }}
              </span>
            </div>
          </div>
        </div>
      </Teleport>

      <!-- Teleported Clock, Timezones, Weather, Almanac & Card Stack Settings Popover -->
      <Teleport to="body">
        <div
          v-if="clockSettingsOpen"
          class="fixed inset-0 z-[58]"
          @click="clockSettingsOpen = false"
        />
        <div
          v-if="clockSettingsOpen"
          ref="clockSettingsPanelRef"
          class="fixed z-[60] w-[23.5rem] max-w-[calc(100vw-24px)] overflow-y-auto space-y-3 rounded-2xl border border-base-content/15 bg-base-100/98 p-4 text-xs text-base-content shadow-2xl backdrop-blur-2xl"
          :style="clockPopoverPos"
          @click.stop
        >
          <div class="flex items-center justify-between">
            <span class="text-sm font-bold">{{ isZh ? '时钟、天气与叠卡设置' : 'Clock & Stack Settings' }}</span>
            <button type="button" class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0" @click="clockSettingsOpen = false">
              <X class="h-3.5 w-3.5" />
            </button>
          </div>

          <!-- 1. Format Toggles -->
          <div class="space-y-2">
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span>{{ isZh ? '显示秒数' : 'Show seconds' }}</span>
              <input v-model="settings.clockShowSeconds" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span>{{ isZh ? '24 小时制（关为 12 小时制）' : '24-Hour Format' }}</span>
              <input v-model="settings.clockUse24Hour" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span>{{ isZh ? '日历显示农历与宜忌' : 'Lunar & Almanac' }}</span>
              <input v-model="settings.clockShowLunarAlmanac" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span>{{ isZh ? '日历显示今日特点与年进度' : 'Day Highlights' }}</span>
              <input v-model="settings.clockShowDayHighlights" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
          </div>

          <!-- 2. Multi-Timezone World Clocks -->
          <div class="space-y-2 border-t border-base-content/10 pt-2.5">
            <div class="font-semibold opacity-80">{{ isZh ? '显示时区（多选可卡片内翻页）' : 'Timezones (Flip in Card)' }}</div>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="tz in clockTimezones"
                :key="tz.id"
                class="badge badge-primary badge-soft badge-md gap-1.5 text-xs"
              >
                <span>{{ tz.label }}</span>
                <button
                  v-if="clockTimezones.length > 1"
                  type="button"
                  class="hover:text-error"
                  @click="removeTimezone(tz.id)"
                >
                  <X class="h-3 w-3" />
                </button>
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5 pt-0.5">
              <button
                v-for="preset in TIMEZONE_PRESETS"
                :key="preset.timeZone"
                type="button"
                class="btn btn-xs h-7 min-h-0 rounded-full px-2.5 text-xs font-normal"
                :class="
                  clockTimezones.some((z) => z.timeZone === preset.timeZone)
                    ? 'btn-primary btn-soft opacity-60'
                    : 'btn-ghost bg-base-200/80 hover:btn-primary'
                "
                :disabled="clockTimezones.some((z) => z.timeZone === preset.timeZone)"
                @click="addTimezonePreset(preset)"
              >
                + {{ isZh ? preset.labelZh : preset.labelEn }}
              </button>
            </div>
          </div>

          <!-- 3. Weather Settings -->
          <div class="space-y-2 border-t border-base-content/10 pt-2.5">
            <label class="flex cursor-pointer items-center justify-between gap-2">
              <span class="font-semibold opacity-85">{{ isZh ? '时钟内显示天气' : 'Show Weather' }}</span>
              <input v-model="settings.clockShowWeather" type="checkbox" class="toggle toggle-primary toggle-xs" />
            </label>
            <div v-if="weatherEnabledAnywhere" class="space-y-2">
              <div class="join w-full">
                <input
                  v-model="weatherCityDraft"
                  type="text"
                  class="input input-bordered input-xs join-item flex-1 text-xs"
                  :placeholder="isZh ? '输入城市（留空自动定位）' : 'City name (blank = auto)'"
                  @keydown.enter.prevent="applyWeatherCity"
                />
                <button type="button" class="btn btn-primary btn-xs join-item text-xs" @click="applyWeatherCity">
                  {{ isZh ? '确定' : 'Set' }}
                </button>
              </div>
              <div class="flex items-center justify-between">
                <span class="opacity-75">{{ isZh ? '温度单位' : 'Unit' }}</span>
                <div class="join">
                  <button
                    type="button"
                    class="btn btn-xs join-item h-6 min-h-0 px-2.5 text-xs"
                    :class="(settings.clockWeatherUnit || 'c') === 'c' ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                    @click="settings.clockWeatherUnit = 'c'"
                  >
                    °C
                  </button>
                  <button
                    type="button"
                    class="btn btn-xs join-item h-6 min-h-0 px-2.5 text-xs"
                    :class="settings.clockWeatherUnit === 'f' ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                    @click="settings.clockWeatherUnit = 'f'"
                  >
                    °F
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- 4. Stacked Extra Modules on Clock Card -->
          <div class="space-y-2 border-t border-base-content/10 pt-2.5">
            <div class="font-semibold opacity-80">
              {{ isZh ? '叠加子卡片（卡片内翻页切换）' : 'Stack Modules (Flip in Card)' }}
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                class="btn btn-xs h-7 gap-1 text-xs"
                :class="stackModules.includes('stopwatch') ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                @click="toggleStackModule('stopwatch')"
              >
                <Timer class="h-3.5 w-3.5" />
                <span>{{ isZh ? '秒表' : 'Watch' }}</span>
              </button>
              <button
                type="button"
                class="btn btn-xs h-7 gap-1 text-xs"
                :class="stackModules.includes('countdown') ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                @click="toggleStackModule('countdown')"
              >
                <Hourglass class="h-3.5 w-3.5" />
                <span>{{ isZh ? '倒计时' : 'Timer' }}</span>
              </button>
              <button
                type="button"
                class="btn btn-xs h-7 gap-1 text-xs"
                :class="stackModules.includes('weather') ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
                @click="toggleStackModule('weather')"
              >
                <CloudSun class="h-3.5 w-3.5" />
                <span>{{ isZh ? '天气卡' : 'Weather' }}</span>
              </button>
            </div>
          </div>
        </div>
      </Teleport>
    </div>

    <!-- Card 2 (Middle): Multi-Doc Markdown Board Card with Auto-Rotate -->
    <div
      v-if="settings.showBoardCard"
      data-diy-id="widget-board"
      data-diy-group="widgets"
      :data-diy-label="isZh ? '个人看板卡片' : 'Personal Board Card'"
      :data-diy-group-label="isZh ? '顶部小组件卡片' : 'Top Widget Cards'"
      class="card group relative cursor-pointer border border-base-content/10 shadow-sm transition-colors hover:border-primary/40"
      :class="[surfaceClass, getDiyHoverClassFor('widget-board', 'widgets')]"
      :style="getDiyStyleFor('widget-board', 'widgets')"
      @mouseenter="boardHovered = true"
      @mouseleave="boardHovered = false"
      @click="onBoardCardClick"
    >
      <div class="card-body p-4">
        <div class="mb-2 flex min-w-0 items-center">
          <h2 class="flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-normal">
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
              :title="isZh ? '上一个文档' : 'Previous document'"
              @click.stop="stepBoardDoc(-1)"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </button>
            <span class="px-1 text-xs font-medium tabular-nums opacity-85">
              {{ activeBoardIndex + 1 }}/{{ boardDocs.length }}
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :title="isZh ? '下一个文档' : 'Next document'"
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
                  ? isZh
                    ? `自动切换已开启（每 ${settings.boardRotateInterval || 8} 秒，悬停暂停）`
                    : `Auto-rotate ON (${settings.boardRotateInterval || 8}s, pauses on hover)`
                  : isZh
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
            :title="isZh ? '新建看板文档' : 'New board document'"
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
      :data-diy-label="isZh ? '浏览器快捷卡片' : 'Browser Shortcuts Card'"
      :data-diy-group-label="isZh ? '顶部小组件卡片' : 'Top Widget Cards'"
      class="card relative overflow-visible border border-base-content/10 shadow-sm hover:z-10"
      :class="[surfaceClass, getDiyHoverClassFor('widget-browser', 'widgets')]"
      :style="getDiyStyleFor('widget-browser', 'widgets')"
    >
      <div class="card-body p-4">
        <div class="mb-2.5 flex items-center justify-between gap-2">
          <h2 class="flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-normal">
            <Compass class="h-3.5 w-3.5 shrink-0 text-primary" />
            <span class="truncate">{{ t.sections.browserShortcuts }}</span>
          </h2>
          <span class="badge badge-ghost badge-xs shrink-0 font-mono">{{ resolvedScheme }}://</span>
        </div>

        <!-- Zero-footprint Floating Hover Action Pill for Browser Shortcuts -->
        <div
          class="absolute top-2.5 right-2.5 z-20 flex items-center gap-0.5 rounded-full border border-base-content/15 bg-base-100/92 px-1 py-0.5 shadow-md backdrop-blur-xl transition-opacity duration-150"
          :class="
            browserSettingsOpen
              ? 'opacity-100'
              : 'opacity-100 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100'
          "
        >
          <button
            type="button"
            class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
            :class="browserSettingsOpen ? 'bg-primary/15 text-primary' : 'opacity-75 hover:opacity-100'"
            :title="isZh ? '开关浏览器快捷按钮' : 'Toggle browser shortcut buttons'"
            @click.stop="toggleBrowserSettings($event)"
          >
            <SlidersHorizontal class="h-3.5 w-3.5" />
          </button>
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

      <!-- Teleported Browser Shortcuts Toggle Popover -->
      <Teleport to="body">
        <div
          v-if="browserSettingsOpen"
          class="fixed inset-0 z-[58]"
          @click="browserSettingsOpen = false"
        />
        <div
          v-if="browserSettingsOpen"
          ref="browserPanelRef"
          class="fixed z-[60] w-72 max-w-[calc(100vw-24px)] overflow-y-auto space-y-3 rounded-2xl border border-base-content/15 bg-base-100/98 p-3.5 text-xs text-base-content shadow-2xl backdrop-blur-2xl"
          :style="browserPopoverPos"
          @click.stop
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-sm leading-snug">
              {{ isZh ? '浏览器快捷按钮设置' : 'Browser Shortcuts' }}
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              @click="browserSettingsOpen = false"
            >
              <X class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="flex items-center justify-between gap-2">
            <span class="opacity-80">{{ t.sections.browserScheme }}</span>
            <select v-model="settings.browserScheme" class="select select-bordered select-xs w-28">
              <option value="auto">Auto</option>
              <option value="chrome">chrome://</option>
              <option value="brave">brave://</option>
              <option value="edge">edge://</option>
            </select>
          </div>

          <div class="space-y-1.5 border-t border-base-content/10 pt-2.5">
            <label
              v-for="def in SHORTCUT_DEFS"
              :key="`bs-toggle-${def.id}`"
              class="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-base-content/5"
            >
              <span class="flex items-center gap-2 min-w-0">
                <component :is="def.icon" class="h-3.5 w-3.5 shrink-0 text-primary" />
                <span class="truncate">{{ t.sections.browserItems[def.id] }}</span>
              </span>
              <input
                v-model="settings.browserShortcuts[def.id]"
                type="checkbox"
                class="toggle toggle-primary toggle-xs shrink-0"
              />
            </label>
          </div>
        </div>
      </Teleport>
    </div>
  </div>

  <BoardEditorModal v-if="boardEditorOpen" :open="boardEditorOpen" @close="boardEditorOpen = false" />
</template>
