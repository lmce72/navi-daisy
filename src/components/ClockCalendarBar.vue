<script setup lang="ts">
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'

const { settings, surfaceClass, t } = useNavigationStore()

const now = ref(new Date())
const calendarOpen = ref(false)
const viewYear = ref(now.value.getFullYear())
const viewMonth = ref(now.value.getMonth()) // 0-11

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
</script>

<template>
  <section class="relative flex flex-col items-center justify-center py-1 sm:py-2">
    <div class="flex flex-col items-center gap-1 text-center">
      <div class="font-bold tracking-tight tabular-nums text-4xl sm:text-5xl leading-none">
        {{ timeText }}
      </div>

      <div class="mt-1 flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs sm:text-sm opacity-80 transition-colors hover:bg-base-content/10 hover:opacity-100"
          @click="calendarOpen = !calendarOpen"
        >
          <Calendar class="h-3.5 w-3.5 text-primary" />
          <span>{{ dateText }}</span>
        </button>
      </div>
    </div>

    <!-- Expandable Mini Calendar Popover -->
    <div v-if="calendarOpen" class="relative z-20 mt-3 w-full max-w-xs">
      <div
        class="rounded-2xl border border-base-content/15 p-3.5 shadow-xl"
        :class="surfaceClass"
      >
        <div class="mb-2.5 flex items-center justify-between gap-2">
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
  </section>
</template>
