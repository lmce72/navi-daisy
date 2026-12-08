<script setup lang="ts">
import {
  ArrowLeftRight,
  Cloud,
  CloudDownload,
  CloudUpload,
  Code2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileUp,
  History,
  Image as ImageIcon,
  Play,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-vue-next'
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
  settings,
  cloudSync,
  cloudHistory,
  localCacheStats,
  t,
  batchAddItems,
  exportConfig,
  importConfig,
  pushToCloud,
  pullFromCloud,
  syncBidirectional,
  fetchCloudHistory,
  restoreCloudSnapshot,
  refreshLocalCacheStats,
  warmLocalCache,
  purgeLocalCache,
  pushToast,
} = useNavigationStore()

const cachingLocal = ref(false)
const loadingHistory = ref(false)
const restoringId = ref('')

async function handleRefreshHistory() {
  loadingHistory.value = true
  await fetchCloudHistory()
  loadingHistory.value = false
}

async function handleRestoreSnapshot(id: string, savedAt: string) {
  const isZh = settings.value.locale === 'zh'
  const msg = isZh
    ? `确定要还原到 ${new Date(savedAt).toLocaleString()} 的云端快照吗？当前云端状态会自动备份一份历史版本。`
    : `Restore cloud snapshot from ${new Date(savedAt).toLocaleString()}? Your current state will be archived automatically.`
  if (!window.confirm(msg)) return
  restoringId.value = id
  await restoreCloudSnapshot(id)
  restoringId.value = ''
}

function formatCacheBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function handleWarmLocalCache() {
  cachingLocal.value = true
  await warmLocalCache()
  cachingLocal.value = false
}

async function handlePurgeLocalCache() {
  cachingLocal.value = true
  await purgeLocalCache()
  cachingLocal.value = false
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      void refreshLocalCacheStats()
      void handleRefreshHistory()
    }
  },
  { immediate: true },
)

const activeTab = ref<'cloud' | 'batch' | 'js' | 'json'>('cloud')
const targetCategoryId = ref('')
const rawText = ref('')
const includeDesc = ref(true)
const includeIcon = ref(true)

const jsCode = ref(`// Return an array of { title, url, description?, icon? }
const sites = [
  ['TypeScript Docs', 'https://www.typescriptlang.org/docs/', 'Official TS Handbook'],
  ['Can I Use', 'https://caniuse.com', 'Browser support tables'],
]
return sites.map(([title, url, description]) => ({ title, url, description }))`)
const jsPreview = ref<Array<{ title: string; url: string; description: string; icon?: string }>>([])
const syncing = ref(false)

watch(
  [() => props.open, sortedCategories],
  ([isOpen]) => {
    if (isOpen && (!targetCategoryId.value || !sortedCategories.value.some((c) => c.id === targetCategoryId.value))) {
      targetCategoryId.value = sortedCategories.value[0]?.id || ''
    }
  },
  { immediate: true },
)

interface ParsedRow {
  title: string
  url: string
  description: string
  icon?: string
}

function parseBookmarksHtml(html: string): ParsedRow[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const anchors = Array.from(doc.querySelectorAll('a[href]'))
  const out: ParsedRow[] = []
  for (const a of anchors) {
    const href = a.getAttribute('href')?.trim() || ''
    if (!/^https?:\/\//i.test(href)) continue
    const title = a.textContent?.trim() || href
    const icon = a.getAttribute('icon') || undefined
    out.push({ title, url: href, description: '', icon })
  }
  return out
}

const parsedRows = computed<ParsedRow[]>(() => {
  const trimmed = rawText.value.trim()
  if (!trimmed) return []

  // Detect Browser Bookmarks HTML
  if (/<a\s+[^>]*href=/i.test(trimmed)) {
    return parseBookmarksHtml(trimmed)
  }

  const lines = trimmed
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
        const titleIdx = urlIdx > 0 ? 0 : parts.length > 1 ? 1 : -1
        const title = titleIdx >= 0 && parts[titleIdx] ? parts[titleIdx]! : urlPart
        const description = parts.filter((_, idx) => idx !== urlIdx && idx !== titleIdx).join(' ')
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

function handleBatchFileUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    rawText.value = String(reader.result || '')
  }
  reader.readAsText(file)
}

function submitBatch() {
  if (!targetCategoryId.value || parsedRows.value.length === 0) return
  batchAddItems(targetCategoryId.value, parsedRows.value, {
    includeDesc: includeDesc.value,
    includeIcon: includeIcon.value,
  })
  rawText.value = ''
  emit('close')
}

function runJsPlugin() {
  try {
    // User-supplied local JS importer script
    const runner = new Function(jsCode.value)
    const output = runner()
    if (!Array.isArray(output)) {
      throw new Error('Must return an array')
    }
    jsPreview.value = output
      .filter((x) => x && typeof x.url === 'string')
      .map((x) => ({
        title: String(x.title || x.url),
        url: String(x.url),
        description: String(x.description || ''),
        icon: typeof x.icon === 'string' ? x.icon : undefined,
      }))
  } catch {
    jsPreview.value = []
    pushToast(t.value.toast.jsPluginError, 'error')
  }
}

function submitJsPlugin() {
  if (!targetCategoryId.value || jsPreview.value.length === 0) return
  batchAddItems(targetCategoryId.value, jsPreview.value, {
    includeDesc: includeDesc.value,
    includeIcon: includeIcon.value,
  })
  jsPreview.value = []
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

function fillDefaultCfEndpoint() {
  cloudSync.value.provider = 'rest'
  const isHttp = typeof window !== 'undefined' && window.location.protocol.startsWith('http')
  cloudSync.value.endpoint = isHttp
    ? '/api/sync'
    : 'https://navi-daisy.rss-cf-proxy.workers.dev/api/sync'
}

function handleDownloadTemplate() {
  const template: NavigationConfigExport = {
    version: 2,
    exportedAt: new Date().toISOString(),
    categories: [{ id: 'cat-sample', name: 'Sample / 示例分类', icon: 'star', collapsed: false, order: 0 }],
    items: [
      {
        id: 'item-sample-1',
        categoryId: 'cat-sample',
        title: 'daisyUI',
        url: 'https://daisyui.com',
        description: 'Tailwind CSS Component Library',
        icon: '/api/favicon?domain=daisyui.com',
        tags: ['ui', 'css'],
        pinned: true,
        clicks: 0,
        lastVisitedAt: null,
        order: 0,
      },
    ],
    searchEngines: [],
    profiles: [],
    settings: {},
  }
  downloadJson(template, 'kaleidscope-template.json')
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

async function handleCloudPush() {
  syncing.value = true
  await pushToCloud()
  syncing.value = false
}

async function handleCloudPull() {
  syncing.value = true
  const ok = await pullFromCloud()
  syncing.value = false
  if (ok) emit('close')
}

async function handleBidirectionalSync() {
  syncing.value = true
  const ok = await syncBidirectional()
  syncing.value = false
  if (ok) emit('close')
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box max-w-2xl rounded-2xl border border-base-content/15 bg-base-100/95 shadow-2xl backdrop-blur-xl">
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-lg font-bold">{{ t.importExport.title }}</h3>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" @click="emit('close')">
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- DaisyUI Tabs (Cloud Sync first as default home tab) -->
      <div role="tablist" class="tabs tabs-box mb-4 flex-wrap">
        <button
          type="button"
          role="tab"
          class="tab gap-1.5 text-xs sm:text-sm"
          :class="{ 'tab-active': activeTab === 'cloud' }"
          @click="activeTab = 'cloud'"
        >
          <Cloud class="h-4 w-4" />
          {{ t.sync.tabCloud }}
        </button>
        <button
          type="button"
          role="tab"
          class="tab gap-1.5 text-xs sm:text-sm"
          :class="{ 'tab-active': activeTab === 'batch' }"
          @click="activeTab = 'batch'"
        >
          <FileSpreadsheet class="h-4 w-4" />
          {{ t.importExport.tabBatch }}
        </button>
        <button
          type="button"
          role="tab"
          class="tab gap-1.5 text-xs sm:text-sm"
          :class="{ 'tab-active': activeTab === 'js' }"
          @click="activeTab = 'js'"
        >
          <Code2 class="h-4 w-4" />
          {{ t.sync.tabJsPlugin }}
        </button>
        <button
          type="button"
          role="tab"
          class="tab gap-1.5 text-xs sm:text-sm"
          :class="{ 'tab-active': activeTab === 'json' }"
          @click="activeTab = 'json'"
        >
          <FileJson class="h-4 w-4" />
          {{ t.importExport.tabJson }}
        </button>
      </div>

      <!-- 1. Smart Batch Import Tab (Markdown / CSV / TSV / Browser HTML Bookmarks) -->
      <div v-if="activeTab === 'batch'" class="space-y-4">
        <p class="text-xs opacity-70">{{ t.importExport.batchHint }}</p>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label class="floating-label mui-field block">
            <span>{{ t.importExport.targetCategory }}</span>
            <select v-model="targetCategoryId" class="select select-bordered w-full">
              <option v-for="cat in sortedCategories" :key="cat.id" :value="cat.id">
                {{ cat.name }}
              </option>
            </select>
          </label>

          <label class="btn btn-outline btn-sm h-10 gap-2 font-normal">
            <FileUp class="h-4 w-4" />
            <span class="truncate text-xs">{{ t.sync.uploadFile }}</span>
            <input
              type="file"
              accept=".md,.csv,.tsv,.txt,.html,.htm"
              class="hidden"
              @change="handleBatchFileUpload"
            />
          </label>
        </div>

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

      <!-- 2. JavaScript Plugin Importer Tab -->
      <div v-else-if="activeTab === 'js'" class="space-y-4">
        <p class="text-xs opacity-70">{{ t.sync.jsHint }}</p>

        <label class="floating-label mui-field block">
          <span>{{ t.importExport.targetCategory }}</span>
          <select v-model="targetCategoryId" class="select select-bordered w-full">
            <option v-for="cat in sortedCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
        </label>

        <textarea
          v-model="jsCode"
          rows="7"
          class="textarea textarea-bordered w-full font-mono text-xs leading-relaxed"
        />

        <div class="flex flex-wrap items-center justify-between gap-2">
          <button type="button" class="btn btn-secondary btn-sm gap-1.5" @click="runJsPlugin">
            <Play class="h-3.5 w-3.5" />
            {{ t.sync.jsRun }}
          </button>
          <span class="badge badge-primary badge-soft badge-sm">
            {{ t.importExport.parsedCount }} {{ jsPreview.length }} {{ t.importExport.itemsUnit }}
          </span>
        </div>

        <div
          v-if="jsPreview.length > 0"
          class="max-h-32 overflow-y-auto rounded-xl border border-base-content/10 bg-base-200/40 p-2 text-xs space-y-1"
        >
          <div v-for="(row, idx) in jsPreview" :key="idx" class="flex items-center justify-between gap-2">
            <span class="font-medium truncate">{{ row.title }}</span>
            <span class="opacity-60 truncate">{{ row.url }}</span>
          </div>
        </div>

        <div class="modal-action">
          <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">
            {{ t.form.cancel }}
          </button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            :disabled="jsPreview.length === 0"
            @click="submitJsPlugin"
          >
            {{ t.importExport.parseAndAdd }} ({{ jsPreview.length }})
          </button>
        </div>
      </div>

      <!-- 3. JSON Import / Export Tab -->
      <div v-else-if="activeTab === 'json'" class="space-y-4">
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

      <!-- 4. Online Cloud Sync Tab (Self-hosted REST / WebDAV) -->
      <div v-else class="space-y-4">
        <label class="floating-label mui-field block">
          <span>{{ t.sync.provider }}</span>
          <select v-model="cloudSync.provider" class="select select-bordered w-full">
            <option value="rest">{{ t.sync.rest }}</option>
            <option value="webdav">{{ t.sync.webdav }}</option>
          </select>
        </label>

        <div class="space-y-1.5">
          <label class="floating-label mui-field block">
            <span>{{ t.sync.endpoint }}</span>
            <input
              v-model="cloudSync.endpoint"
              type="text"
              class="input input-bordered w-full"
              placeholder="/api/sync"
            />
          </label>
          <div class="flex justify-end">
            <button
              type="button"
              class="btn btn-ghost btn-xs text-primary"
              @click="fillDefaultCfEndpoint"
            >
              {{ t.sync.useCfDefault }}
            </button>
          </div>
        </div>

        <label v-if="cloudSync.provider === 'rest'" class="floating-label mui-field block">
          <span>{{ t.sync.token }}</span>
          <input
            v-model="cloudSync.token"
            type="password"
            class="input input-bordered w-full"
            placeholder="SYNC_SECRET"
          />
        </label>

        <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label class="floating-label mui-field block">
            <span>{{ t.sync.username }}</span>
            <input v-model="cloudSync.username" type="text" class="input input-bordered w-full" />
          </label>
          <label class="floating-label mui-field block">
            <span>{{ t.sync.password }}</span>
            <input v-model="cloudSync.password" type="password" class="input input-bordered w-full" />
          </label>
        </div>

        <label class="flex cursor-pointer items-center justify-between rounded-xl bg-base-200/60 px-3.5 py-2.5 text-xs">
          <span>{{ t.sync.autoSync }}</span>
          <input
            v-model="cloudSync.autoSync"
            type="checkbox"
            class="toggle toggle-primary toggle-sm"
          />
        </label>

        <div class="flex items-center justify-between rounded-xl bg-base-200/60 px-3.5 py-2 text-xs">
          <span class="opacity-70">{{ t.sync.lastSync }}:</span>
          <span class="font-mono">
            {{ cloudSync.lastSyncedAt ? new Date(cloudSync.lastSyncedAt).toLocaleString() : t.sync.never }}
          </span>
        </div>

        <div class="space-y-2 pt-1">
          <button
            type="button"
            class="btn btn-primary w-full gap-2"
            :disabled="!cloudSync.endpoint.trim() || syncing"
            @click="handleBidirectionalSync"
          >
            <ArrowLeftRight class="h-4 w-4" />
            {{ settings.locale === 'zh' ? '双向智能同步（推荐）' : 'Bidirectional Sync (Recommended)' }}
          </button>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="btn btn-outline btn-sm gap-1.5"
              :disabled="!cloudSync.endpoint.trim() || syncing"
              @click="handleCloudPush"
            >
              <CloudUpload class="h-3.5 w-3.5" />
              {{ t.sync.push }}
            </button>
            <button
              type="button"
              class="btn btn-outline btn-sm gap-1.5"
              :disabled="!cloudSync.endpoint.trim() || syncing"
              @click="handleCloudPull"
            >
              <CloudDownload class="h-3.5 w-3.5" />
              {{ t.sync.pull }}
            </button>
          </div>
        </div>

        <!-- Cloud Version History & 1-Click Restore -->
        <div
          v-if="cloudSync.provider === 'rest'"
          class="space-y-2 rounded-2xl border border-base-content/10 bg-base-200/45 p-3 text-xs"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 font-semibold">
              <History class="h-3.5 w-3.5 text-primary" />
              {{ settings.locale === 'zh' ? '云端历史版本还原（最多保留 20 份）' : 'Cloud Version History (Last 20)' }}
            </span>
            <button
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0"
              :disabled="loadingHistory"
              :title="settings.locale === 'zh' ? '刷新历史版本' : 'Refresh history'"
              @click="handleRefreshHistory"
            >
              <RefreshCw class="h-3 w-3" :class="{ 'animate-spin': loadingHistory }" />
            </button>
          </div>

          <div v-if="cloudHistory.length > 0" class="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
            <div
              v-for="snap in cloudHistory"
              :key="snap.id"
              class="flex items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-100/75 px-2.5 py-1.5"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-medium tabular-nums">
                    {{ new Date(snap.savedAt).toLocaleString() }}
                  </span>
                  <span
                    v-if="snap.hasWallpaper"
                    class="badge badge-primary badge-soft badge-xs gap-0.5"
                  >
                    <ImageIcon class="h-2.5 w-2.5" />
                    {{ settings.locale === 'zh' ? '含壁纸' : 'Wallpaper' }}
                  </span>
                  <span v-if="snap.reason === 'pre-restore'" class="badge badge-ghost badge-xs">
                    {{ settings.locale === 'zh' ? '还原前备份' : 'Pre-restore' }}
                  </span>
                </div>
                <div class="mt-0.5 truncate text-xs opacity-65">
                  {{ snap.activeProfileName }} · {{ snap.itemCount }} {{ settings.locale === 'zh' ? '个站点' : 'sites' }} · {{ formatCacheBytes(snap.bytes) }}
                </div>
              </div>
              <button
                type="button"
                class="btn btn-outline btn-xs shrink-0 gap-1 rounded-full"
                :disabled="Boolean(restoringId)"
                @click="handleRestoreSnapshot(snap.id, snap.savedAt)"
              >
                <span v-if="restoringId === snap.id" class="loading loading-spinner loading-xs" />
                <RotateCcw v-else class="h-3 w-3" />
                <span>{{ settings.locale === 'zh' ? '还原' : 'Restore' }}</span>
              </button>
            </div>
          </div>
          <div v-else class="py-2 text-center text-xs opacity-60">
            {{
              settings.locale === 'zh'
                ? '每次推送云端同步前会自动归档旧版本，方便随时一键回滚。'
                : 'Previous cloud configs are archived automatically before each sync.'
            }}
          </div>
        </div>

        <!-- Local Fast-Load Cache (IndexedDB + Service Worker) -->
        <div class="space-y-2 rounded-2xl border border-base-content/10 bg-base-200/45 p-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold">
              {{ settings.locale === 'zh' ? '本地快速加载缓存（IndexedDB + 离线页面）' : 'Local Fast-Load Cache (IndexedDB + Offline)' }}
            </span>
            <span class="badge badge-ghost badge-xs tabular-nums">
              {{ localCacheStats.blobCount }} {{ settings.locale === 'zh' ? '资源' : 'assets' }} · {{ formatCacheBytes(localCacheStats.blobBytes) }}
            </span>
          </div>
          <label class="flex cursor-pointer items-center justify-between rounded-xl bg-base-100/70 px-2.5 py-1.5">
            <span>
              {{ settings.locale === 'zh' ? '自动保存页面与数据到本地' : 'Auto-save page & data locally' }}
            </span>
            <input
              v-model="settings.autoLocalCache"
              type="checkbox"
              class="toggle toggle-primary toggle-xs"
            />
          </label>
          <p class="text-xs opacity-65">
            {{
              settings.locale === 'zh'
                ? '页面静态资源、站点配置、壁纸与云端字体均自动保存在本地，下次打开秒开且支持离线访问。'
                : 'Page shell, settings, wallpapers, and cloud fonts are cached locally for instant startup & offline access.'
            }}
          </p>
          <div class="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              class="btn btn-primary btn-soft btn-xs rounded-full"
              :disabled="cachingLocal"
              @click="handleWarmLocalCache"
            >
              {{ settings.locale === 'zh' ? '立即缓存到本地' : 'Cache Locally Now' }}
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-xs rounded-full opacity-75 hover:opacity-100"
              :disabled="cachingLocal"
              @click="handlePurgeLocalCache"
            >
              {{ settings.locale === 'zh' ? '清除本地缓存' : 'Clear Cache' }}
            </button>
          </div>
        </div>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop" @click="emit('close')">
      <button type="button">close</button>
    </form>
  </dialog>
</template>
