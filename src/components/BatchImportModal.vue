<script setup lang="ts">
import { Download, FileJson, FileSpreadsheet, Upload, X } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavigationConfigExport } from '../types/navigation'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const {
  sortedCategories,
  t,
  batchAddItems,
  exportConfig,
  importConfig,
  pushToast,
} = useNavigationStore()

const activeTab = ref<'batch' | 'json'>('batch')
const targetCategoryId = ref('')
const rawText = ref('')
const includeDesc = ref(true)
const includeIcon = ref(true)

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && !targetCategoryId.value) {
      targetCategoryId.value = sortedCategories.value[0]?.id || ''
    }
  },
)

interface ParsedRow {
  title: string
  url: string
  description: string
}

const parsedRows = computed<ParsedRow[]>(() => {
  const lines = rawText.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const results: ParsedRow[] = []

  for (const line of lines) {
    // 1. Markdown link: [Title](https://example.com) optional desc
    const mdMatch = line.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)(?:\s*[-–—:]\s*(.*))?/)
    if (mdMatch) {
      results.push({
        title: mdMatch[1]!.trim(),
        url: mdMatch[2]!.trim(),
        description: (mdMatch[3] || '').trim(),
      })
      continue
    }

    // 2. CSV / TSV: Title, URL, Description
    const sep = line.includes('\t') ? '\t' : line.includes(',') ? ',' : null
    if (sep) {
      const parts = line.split(sep).map((p) => p.trim().replace(/^"|"$/g, ''))
      const urlPart = parts.find((p) => /^https?:\/\//i.test(p) || /\.[a-z]{2,}(\/|$)/i.test(p))
      if (urlPart) {
        const urlIdx = parts.indexOf(urlPart)
        const title = urlIdx > 0 ? parts[0]! : parts[1] || urlPart
        const description = parts.filter((_, idx) => idx !== urlIdx && idx !== 0).join(' ')
        results.push({
          title,
          url: /^https?:\/\//i.test(urlPart) ? urlPart : `https://${urlPart}`,
          description,
        })
        continue
      }
    }

    // 3. Plain URL
    if (/^https?:\/\//i.test(line) || /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(line)) {
      const url = /^https?:\/\//i.test(line) ? line : `https://${line}`
      let title = line
      try {
        title = new URL(url).hostname.replace(/^www\./, '')
      } catch {
        // fallback
      }
      results.push({ title, url, description: '' })
    }
  }

  return results
})

function submitBatch() {
  if (!targetCategoryId.value || parsedRows.value.length === 0) return
  batchAddItems(targetCategoryId.value, parsedRows.value, {
    includeDesc: includeDesc.value,
    includeIcon: includeIcon.value,
  })
  rawText.value = ''
  emit('close')
}

function downloadJson(data: object, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function handleExport() {
  downloadJson(exportConfig(), `navi-daisy-config-${new Date().toISOString().slice(0, 10)}.json`)
  pushToast(t.value.toast.exported, 'success')
}

function handleDownloadTemplate() {
  const template: NavigationConfigExport = {
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: [{ id: 'cat-sample', name: 'Sample / 示例分类', icon: '🌟', collapsed: false, order: 0 }],
    items: [
      {
        id: 'item-sample-1',
        categoryId: 'cat-sample',
        title: 'daisyUI',
        url: 'https://daisyui.com',
        description: 'Tailwind CSS Component Library',
        icon: 'https://www.google.com/s2/favicons?domain=daisyui.com&sz=64',
        tags: ['ui', 'css'],
        pinned: true,
        clicks: 0,
        lastVisitedAt: null,
        order: 0,
      },
    ],
    searchEngines: [],
    settings: {},
  }
  downloadJson(template, 'navi-daisy-template.json')
}

function handleFileImport(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result)) as NavigationConfigExport
      importConfig(parsed)
      emit('close')
    } catch {
      pushToast('Invalid JSON file', 'error')
    }
  }
  reader.readAsText(file)
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box max-w-2xl rounded-2xl border border-base-content/10">
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-lg font-bold">{{ t.importExport.title }}</h3>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" @click="emit('close')">
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- DaisyUI Tabs -->
      <div role="tablist" class="tabs tabs-box mb-4">
        <button
          type="button"
          role="tab"
          class="tab gap-1.5"
          :class="{ 'tab-active': activeTab === 'batch' }"
          @click="activeTab = 'batch'"
        >
          <FileSpreadsheet class="h-4 w-4" />
          {{ t.importExport.tabBatch }}
        </button>
        <button
          type="button"
          role="tab"
          class="tab gap-1.5"
          :class="{ 'tab-active': activeTab === 'json' }"
          @click="activeTab = 'json'"
        >
          <FileJson class="h-4 w-4" />
          {{ t.importExport.tabJson }}
        </button>
      </div>

      <!-- Smart Batch Import Tab -->
      <div v-if="activeTab === 'batch'" class="space-y-4">
        <p class="text-xs opacity-70">{{ t.importExport.batchHint }}</p>

        <label class="floating-label mui-field block">
          <span>{{ t.importExport.targetCategory }}</span>
          <select v-model="targetCategoryId" class="select select-bordered w-full">
            <option v-for="cat in sortedCategories" :key="cat.id" :value="cat.id">
              {{ cat.icon }} {{ cat.name }}
            </option>
          </select>
        </label>

        <textarea
          v-model="rawText"
          rows="6"
          class="textarea textarea-bordered w-full font-mono text-xs"
          placeholder="[daisyUI](https://daisyui.com) - Tailwind component library&#10;GitHub, https://github.com, Code hosting&#10;https://vite.dev"
        />

        <!-- Optional Checkboxes for desc & icon -->
        <div class="flex flex-wrap items-center gap-4 rounded-xl bg-base-200/60 px-3.5 py-2.5">
          <label class="flex cursor-pointer items-center gap-2 text-xs">
            <input v-model="includeDesc" type="checkbox" class="checkbox checkbox-primary checkbox-xs" />
            <span>{{ t.importExport.includeDesc }}</span>
          </label>
          <label class="flex cursor-pointer items-center gap-2 text-xs">
            <input v-model="includeIcon" type="checkbox" class="checkbox checkbox-primary checkbox-xs" />
            <span>{{ t.importExport.includeIcon }}</span>
          </label>
          <span class="ml-auto badge badge-primary badge-soft badge-sm">
            {{ t.importExport.parsedCount }} {{ parsedRows.length }} {{ t.importExport.itemsUnit }}
          </span>
        </div>

        <div class="modal-action">
          <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">
            {{ t.form.cancel }}
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="parsedRows.length === 0"
            @click="submitBatch"
          >
            {{ t.importExport.parseAndAdd }} ({{ parsedRows.length }})
          </button>
        </div>
      </div>

      <!-- JSON Import / Export Tab -->
      <div v-else class="space-y-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button type="button" class="btn btn-primary btn-outline gap-2" @click="handleExport">
            <Download class="h-4 w-4" />
            {{ t.importExport.exportJson }}
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-outline gap-2"
            @click="handleDownloadTemplate"
          >
            <FileJson class="h-4 w-4" />
            {{ t.importExport.downloadTemplate }}
          </button>
        </div>

        <div class="divider text-xs opacity-60">OR</div>

        <label
          class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-base-content/20 bg-base-200/40 p-6 transition-colors hover:border-primary/50 hover:bg-base-200/70"
        >
          <Upload class="h-6 w-6 text-primary" />
          <span class="text-sm font-medium">{{ t.importExport.importJson }}</span>
          <input type="file" accept=".json,application/json" class="hidden" @change="handleFileImport" />
        </label>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop" @click="emit('close')">
      <button type="button">close</button>
    </form>
  </dialog>
</template>
