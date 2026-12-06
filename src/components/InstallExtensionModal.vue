<script setup lang="ts">
import {
  AlertCircle,
  Check,
  CloudUpload,
  Copy,
  Download,
  FolderOpen,
  Puzzle,
  RefreshCw,
  Smartphone,
  ToggleRight,
  X,
} from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { appendFileToZip } from '../utils/zipPatcher'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const {
  settings,
  cloudSync,
  isExtensionRuntime,
  pushToCloud,
  buildExtensionBootstrapPayload,
  pushToast,
} = useNavigationStore()

const isZh = computed(() => settings.value.locale === 'zh')

const embedConfig = ref(true)
const syncBeforeDownload = ref(true)
const isProcessing = ref(false)
const downloaded = ref(false)
const errorMessage = ref('')
const copiedTarget = ref('')

const browserExtensionUrls = [
  { id: 'chrome', label: 'Chrome', url: 'chrome://extensions' },
  { id: 'brave', label: 'Brave', url: 'brave://extensions' },
  { id: 'edge', label: 'Edge', url: 'edge://extensions' },
]

async function copyUrl(id: string, url: string) {
  try {
    await navigator.clipboard.writeText(url)
    copiedTarget.value = id
    pushToast(
      isZh.value ? `已复制 ${url}，请粘贴到浏览器地址栏打开` : `Copied ${url} — paste into address bar`,
      'success',
    )
    window.setTimeout(() => {
      if (copiedTarget.value === id) copiedTarget.value = ''
    }, 2200)
  } catch {
    pushToast(isZh.value ? '复制失败，请手动输入地址' : 'Copy failed', 'warning')
  }
}

async function handleDownloadExtension() {
  if (isProcessing.value) return
  isProcessing.value = true
  errorMessage.value = ''

  try {
    // 1. Push latest web settings to cloud so any device stays in sync
    if (syncBeforeDownload.value && cloudSync.value.endpoint.trim()) {
      await pushToCloud()
    }

    // 2. Fetch the latest pre-built extension zip from Cloudflare Workers static assets
    const zipUrl = `${window.location.origin}/downloads/astroscope-navi-extension.zip?t=${Date.now()}`
    const res = await fetch(zipUrl, { cache: 'no-store' })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    const rawBuffer = await res.arrayBuffer()

    // 3. Optionally inject sync-bootstrap.json (cloudSync credentials + autoSync: true + snapshot)
    let finalBlob: Blob
    if (embedConfig.value) {
      const payload = buildExtensionBootstrapPayload(true)
      const jsonBytes = new TextEncoder().encode(JSON.stringify(payload, null, 2))
      finalBlob = appendFileToZip(rawBuffer, 'sync-bootstrap.json', jsonBytes)
    } else {
      finalBlob = new Blob([rawBuffer], { type: 'application/zip' })
    }

    // 4. Trigger download
    const objectUrl = URL.createObjectURL(finalBlob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = 'astroscope-navi-extension.zip'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000)

    downloaded.value = true
    pushToast(
      isZh.value
        ? '扩展安装包已下载（已预置自动云同步配置）'
        : 'Extension package downloaded with auto-sync config',
      'success',
    )
  } catch (err) {
    errorMessage.value =
      isZh.value
        ? `下载失败：${err instanceof Error ? err.message : '网络异常'}`
        : `Download failed: ${err instanceof Error ? err.message : 'Network error'}`
  } finally {
    isProcessing.value = false
  }
}
</script>

<template>
  <dialog
    class="modal"
    :class="{ 'modal-open': open }"
    :open="open"
    role="dialog"
    aria-modal="true"
  >
    <div
      class="modal-box max-w-xl border border-base-content/15 bg-base-100/95 p-5 shadow-2xl backdrop-blur-xl"
    >
      <!-- Header -->
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-3">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
          >
            <Puzzle class="h-5 w-5" />
          </span>
          <div>
            <h3 class="text-base font-bold leading-tight">
              {{ isZh ? '安装 AstroScope 浏览器扩展' : 'Install AstroScope Extension' }}
            </h3>
            <p class="mt-0.5 text-xs opacity-70">
              {{
                isZh
                  ? '接管 Chrome / Brave / Edge 新标签页，安装后自动同步当前所有设置与站点'
                  : 'Replace New Tab in Chrome / Brave / Edge with automatic settings sync'
              }}
            </p>
          </div>
        </div>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-circle"
          @click="emit('close')"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Already inside extension banner -->
      <div
        v-if="isExtensionRuntime"
        class="mt-4 flex items-center gap-2.5 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-xs text-success"
      >
        <Check class="h-4 w-4 shrink-0" />
        <span>
          {{
            isZh
              ? '当前已在浏览器扩展模式运行，所有配置通过云端双向自动同步。'
              : 'Already running as a browser extension with cloud sync.'
          }}
        </span>
      </div>

      <!-- Sync & Package Options -->
      <div class="mt-4 space-y-2.5 rounded-xl border border-base-content/10 bg-base-200/45 p-3.5">
        <label class="flex cursor-pointer items-start gap-2.5">
          <input
            v-model="syncBeforeDownload"
            type="checkbox"
            class="checkbox checkbox-primary checkbox-xs mt-0.5"
          />
          <div class="text-xs leading-relaxed">
            <div class="font-medium flex items-center gap-1.5">
              <CloudUpload class="h-3.5 w-3.5 text-primary" />
              {{ isZh ? '下载前先将当前网页配置推送至云端' : 'Push current web settings to cloud before download' }}
            </div>
            <div class="opacity-65">
              {{
                isZh
                  ? '确保云端保存的是你此刻最新的分类、站点、壁纸与主题设置'
                  : 'Ensures cloud storage has your latest categories, sites, wallpaper and theme'
              }}
            </div>
          </div>
        </label>

        <label class="flex cursor-pointer items-start gap-2.5">
          <input
            v-model="embedConfig"
            type="checkbox"
            class="checkbox checkbox-primary checkbox-xs mt-0.5"
          />
          <div class="text-xs leading-relaxed">
            <div class="font-medium flex items-center gap-1.5">
              <RefreshCw class="h-3.5 w-3.5 text-primary" />
              {{ isZh ? '在扩展包内预置同步配置与当前快照（推荐）' : 'Bundle sync config & snapshot inside ZIP (Recommended)' }}
            </div>
            <div class="opacity-65">
              {{
                isZh
                  ? '加载扩展后首次打开新标签页即自动启用双向云同步并恢复全部数据，无需手动配置'
                  : 'Auto-enables bidirectional cloud sync and restores everything on first New Tab'
              }}
            </div>
          </div>
        </label>
      </div>

      <!-- Error notice -->
      <div
        v-if="errorMessage"
        class="mt-3 flex items-center gap-2 rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-xs text-error"
      >
        <AlertCircle class="h-4 w-4 shrink-0" />
        <span>{{ errorMessage }}</span>
      </div>

      <!-- Primary Download Button -->
      <div class="mt-4">
        <button
          type="button"
          class="btn btn-primary w-full gap-2 rounded-xl"
          :disabled="isProcessing"
          @click="handleDownloadExtension"
        >
          <span v-if="isProcessing" class="loading loading-spinner loading-xs" />
          <Check v-else-if="downloaded" class="h-4 w-4" />
          <Download v-else class="h-4 w-4" />
          <span>
            {{
              isProcessing
                ? isZh
                  ? '正在同步配置并打包扩展...'
                  : 'Syncing & packaging extension...'
                : downloaded
                  ? isZh
                    ? '重新下载扩展包 (.zip)'
                    : 'Download Extension Package Again (.zip)'
                  : isZh
                    ? '一键同步设置并下载扩展 (.zip)'
                    : 'Sync Settings & Download Extension (.zip)'
            }}
          </span>
        </button>
      </div>

      <!-- 3-Step Install Guide -->
      <div class="mt-4 space-y-2.5 rounded-xl border border-base-content/10 bg-base-200/35 p-3.5 text-xs">
        <div class="font-semibold opacity-85">
          {{ isZh ? '安装步骤（约 20 秒，装完即自动同步）' : 'Install Steps (~20s, auto-syncs on launch)' }}
        </div>

        <ol class="space-y-2 opacity-85">
          <li class="flex items-start gap-2">
            <span
              class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary"
            >
              1
            </span>
            <span class="flex-1">
              {{
                isZh
                  ? '解压下载的 astroscope-navi-extension.zip 到一个不会误删的文件夹。'
                  : 'Unzip astroscope-navi-extension.zip to a permanent folder.'
              }}
            </span>
          </li>

          <li class="flex items-start gap-2">
            <span
              class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary"
            >
              2
            </span>
            <div class="flex-1 space-y-1.5">
              <div>
                {{
                  isZh
                    ? '复制下方扩展管理页地址到浏览器地址栏打开，并开启右上角「开发者模式」：'
                    : 'Copy & open your browser extensions page and enable Developer Mode:'
                }}
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="b in browserExtensionUrls"
                  :key="b.id"
                  type="button"
                  class="btn btn-xs gap-1 rounded-lg border-base-content/15 bg-base-100 hover:border-primary/40"
                  @click="copyUrl(b.id, b.url)"
                >
                  <Check v-if="copiedTarget === b.id" class="h-3 w-3 text-success" />
                  <Copy v-else class="h-3 w-3 opacity-70" />
                  <span>{{ b.label }}</span>
                  <code class="text-[10px] opacity-65">{{ b.url }}</code>
                </button>
              </div>
            </div>
          </li>

          <li class="flex items-start gap-2">
            <span
              class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary"
            >
              3
            </span>
            <span class="flex-1 inline-flex flex-wrap items-center gap-1">
              <ToggleRight class="h-3.5 w-3.5 text-primary inline shrink-0" />
              <FolderOpen class="h-3.5 w-3.5 text-primary inline shrink-0" />
              {{
                isZh
                  ? '点击「加载已解压的扩展程序」选中解压目录，新建标签页即可自动完成云同步。'
                  : 'Click "Load unpacked", pick the folder, and open a New Tab — your settings sync automatically.'
              }}
            </span>
          </li>
        </ol>

        <div class="flex items-start gap-2 border-t border-base-content/10 pt-2.5 text-[11px] opacity-65">
          <Smartphone class="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {{
              isZh
                ? '手机端浏览器不支持桌面新标签页扩展，请通过浏览器菜单「添加到主屏幕」安装网页版，同样支持离线秒开与自动云同步。'
                : 'Mobile browsers do not support desktop New Tab extensions. Use "Add to Home Screen" for offline fast-load & cloud sync.'
            }}
          </span>
        </div>
      </div>
    </div>

    <form method="dialog" class="modal-backdrop">
      <button type="button" @click="emit('close')">close</button>
    </form>
  </dialog>
</template>
