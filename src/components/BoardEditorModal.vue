<script setup lang="ts">
import {
  AArrowUp,
  Bold,
  CheckSquare,
  Code,
  Columns2,
  Eye,
  Heading2,
  Image as ImageIcon,
  Italic,
  Link2,
  PenLine,
  Play,
  Plus,
  Quote,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next'
import { computed, nextTick, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { renderMarkdown } from '../utils/markdown'
import AppIcon from './AppIcon.vue'
import IconPicker from './IconPicker.vue'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const {
  settings,
  boardDocs,
  activeBoardDoc,
  selectBoardDoc,
  createBoardDoc,
  updateBoardDoc,
  deleteBoardDoc,
  t,
  pushToast,
} = useNavigationStore()

const editingDocId = ref('')
const draftTitle = ref('')
const draftIcon = ref('lucide:layout-dashboard')
const draftMarkdown = ref('')
const viewMode = ref<'split' | 'edit' | 'preview'>('split')
const showHeaderIconPicker = ref(false)
const showInlineIconPicker = ref(false)
const iconColor = ref('#3b82f6')
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

function loadDocIntoDraft(docId?: string) {
  const target =
    (docId ? boardDocs.value.find((d) => d.id === docId) : undefined) ?? activeBoardDoc.value
  if (!target) return
  editingDocId.value = target.id
  draftTitle.value = target.title || ''
  draftIcon.value = target.icon || 'lucide:layout-dashboard'
  draftMarkdown.value = target.markdown || ''
}

function flushCurrentDraft() {
  if (!editingDocId.value) return
  updateBoardDoc(editingDocId.value, {
    title: draftTitle.value.trim(),
    icon: draftIcon.value || 'lucide:layout-dashboard',
    markdown: draftMarkdown.value,
  })
}

function switchDoc(docId: string) {
  if (docId === editingDocId.value) return
  flushCurrentDraft()
  selectBoardDoc(docId)
  loadDocIntoDraft(docId)
}

function addDoc() {
  flushCurrentDraft()
  const created = createBoardDoc()
  loadDocIntoDraft(created.id)
  nextTick(() => {
    textareaRef.value?.focus()
  })
}

function removeDoc(docId: string) {
  if (boardDocs.value.length <= 1) return
  if (docId === editingDocId.value) {
    flushCurrentDraft()
  }
  deleteBoardDoc(docId)
  loadDocIntoDraft(activeBoardDoc.value?.id)
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      loadDocIntoDraft(activeBoardDoc.value?.id)
      showHeaderIconPicker.value = false
      showInlineIconPicker.value = false
      nextTick(() => {
        textareaRef.value?.focus()
      })
    }
  },
  { immediate: true },
)

const renderedHtml = computed(() => renderMarkdown(draftMarkdown.value))

function insertAtCursor(before: string, after = '', placeholder = '') {
  const el = textareaRef.value
  if (!el) {
    draftMarkdown.value += `${before}${placeholder}${after}`
    return
  }
  const start = el.selectionStart
  const end = el.selectionEnd
  const selected = draftMarkdown.value.slice(start, end) || placeholder
  draftMarkdown.value =
    draftMarkdown.value.slice(0, start) + before + selected + after + draftMarkdown.value.slice(end)
  nextTick(() => {
    el.focus()
    const cursorPos = start + before.length + selected.length
    el.setSelectionRange(cursorPos, cursorPos)
  })
}

function normalizeToIconToken(selectedIcon: string): string {
  // IconPicker emits "https://api.iconify.design/prefix/name.svg?color=%23..."
  const m = selectedIcon.match(/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\/([^/]+)\/([^?]+)\.svg(?:\?color=([^&]+))?/)
  if (m) {
    const prefix = decodeURIComponent(m[1]!)
    const name = decodeURIComponent(m[2]!)
    const color = m[3] ? decodeURIComponent(m[3]) : ''
    return color ? `icon[${prefix}:${name}|${color}]` : `icon[${prefix}:${name}]`
  }
  if (/^https?:\/\//i.test(selectedIcon)) {
    return `icon[${selectedIcon}]`
  }
  if (selectedIcon.includes(':')) {
    return `icon[${selectedIcon}]`
  }
  return `icon[lucide:${selectedIcon}]`
}

function onSelectInlineIcon(iconVal: string) {
  const token = normalizeToIconToken(iconVal)
  insertAtCursor(`${token} `)
  showInlineIconPicker.value = false
}

function insertImageByUrl() {
  const url = window.prompt(t.value.sections.boardImageUrlPrompt, 'https://')
  if (!url || !url.trim() || url.trim() === 'https://') return
  insertAtCursor(`![image](${url.trim()})\n`)
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('read failed'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('decode failed'))
      img.onload = () => {
        const maxDim = 960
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
        if (!ctx) {
          resolve(String(reader.result || ''))
          return
        }
        ctx.drawImage(img, 0, 0, width, height)
        const webp = canvas.toDataURL('image/webp', 0.82)
        resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = String(reader.result || '')
    }
    reader.readAsDataURL(file)
  })
}

async function handleImageFile(file: File) {
  if (!file.type.startsWith('image/')) return
  try {
    const dataUrl = await compressImageFile(file)
    const cleanName = file.name.replace(/\.[^.]+$/, '') || 'image'
    insertAtCursor(`![${cleanName}](${dataUrl})\n`)
  } catch {
    pushToast('图片读取失败 / Failed to read image', 'error')
  }
}

async function onFileInputChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    await handleImageFile(file)
  }
  input.value = ''
}

async function onPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items
  if (!items) return
  for (const item of Array.from(items)) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) {
        e.preventDefault()
        await handleImageFile(file)
        return
      }
    }
  }
}

function saveAndClose() {
  flushCurrentDraft()
  emit('close')
}

function onKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    saveAndClose()
  } else if (e.key === 'Escape') {
    emit('close')
  }
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }" @keydown="onKeydown">
    <div
      class="modal-box flex max-h-[88vh] w-full max-w-4xl flex-col rounded-3xl border border-base-content/15 bg-base-100 p-5 shadow-2xl"
    >
      <!-- Multi-Document Tabs Bar + Auto-Rotate Settings -->
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-base-content/10 bg-base-200/45 px-2.5 py-1.5">
        <div class="flex flex-1 flex-wrap items-center gap-1 min-w-0">
          <div
            v-for="(doc, idx) in boardDocs"
            :key="doc.id"
            class="group flex items-center gap-1 rounded-xl border px-2 py-1 text-xs transition-colors"
            :class="
              editingDocId === doc.id
                ? 'border-primary/50 bg-primary/15 text-primary font-semibold'
                : 'border-transparent bg-base-100/75 hover:border-base-content/15'
            "
          >
            <button
              type="button"
              class="flex max-w-32 items-center gap-1.5 truncate"
              @click="switchDoc(doc.id)"
            >
              <AppIcon :name="doc.icon || 'lucide:layout-dashboard'" size-class="h-3.5 w-3.5 shrink-0" />
              <span class="truncate">{{ doc.title || `${t.sections.boardCard} ${idx + 1}` }}</span>
            </button>
            <button
              v-if="boardDocs.length > 1"
              type="button"
              class="btn btn-ghost btn-xs btn-circle h-4 w-4 min-h-0 opacity-50 hover:text-error hover:opacity-100"
              :title="t.form.delete"
              @click.stop="removeDoc(doc.id)"
            >
              <Trash2 class="h-2.5 w-2.5" />
            </button>
          </div>

          <button
            type="button"
            class="btn btn-ghost btn-xs gap-1 rounded-xl text-primary hover:bg-primary/15"
            @click="addDoc"
          >
            <Plus class="h-3.5 w-3.5" />
            <span>{{ settings.locale === 'zh' ? '新建文档' : 'New Doc' }}</span>
          </button>
        </div>

        <!-- Auto-rotate toggle & interval -->
        <div
          v-if="boardDocs.length > 1"
          class="flex shrink-0 items-center gap-1.5 text-[11px]"
        >
          <label class="flex cursor-pointer items-center gap-1">
            <Play class="h-3 w-3 text-primary" />
            <span class="opacity-75">{{ settings.locale === 'zh' ? '自动切换' : 'Auto' }}</span>
            <input
              v-model="settings.boardAutoRotate"
              type="checkbox"
              class="toggle toggle-primary toggle-xs"
            />
          </label>
          <select
            v-if="settings.boardAutoRotate"
            v-model.number="settings.boardRotateInterval"
            class="select select-bordered select-xs h-6 min-h-0 w-16 text-[11px]"
          >
            <option :value="4">4s</option>
            <option :value="8">8s</option>
            <option :value="15">15s</option>
            <option :value="30">30s</option>
          </select>
        </div>
      </div>

      <!-- Header: Icon Picker + Title Input + Close -->
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-base-content/10">
        <div class="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            class="btn btn-sm btn-circle border border-base-content/15 bg-base-200/70"
            :title="t.sections.boardInsertIcon"
            @click="showHeaderIconPicker = !showHeaderIconPicker; showInlineIconPicker = false"
          >
            <AppIcon :name="draftIcon" size-class="h-4 w-4 text-primary" />
          </button>
          <input
            v-model="draftTitle"
            type="text"
            class="input input-bordered input-sm flex-1 font-semibold"
            :placeholder="t.sections.boardTitlePlaceholder"
          />
        </div>

        <div class="join inline-flex shrink-0">
          <button
            type="button"
            class="btn btn-xs join-item gap-1"
            :class="viewMode === 'edit' ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="viewMode = 'edit'"
          >
            <PenLine class="h-3 w-3" />
            <span class="hidden sm:inline">{{ t.sections.boardModeEdit }}</span>
          </button>
          <button
            type="button"
            class="btn btn-xs join-item gap-1"
            :class="viewMode === 'split' ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="viewMode = 'split'"
          >
            <Columns2 class="h-3 w-3" />
            <span class="hidden sm:inline">{{ t.sections.boardModeSplit }}</span>
          </button>
          <button
            type="button"
            class="btn btn-xs join-item gap-1"
            :class="viewMode === 'preview' ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="viewMode = 'preview'"
          >
            <Eye class="h-3 w-3" />
            <span class="hidden sm:inline">{{ t.sections.boardModePreview }}</span>
          </button>
        </div>

        <button type="button" class="btn btn-ghost btn-sm btn-circle" @click="emit('close')">
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Optional Header Icon Picker (Standalone Window) -->
      <IconPicker
        v-if="showHeaderIconPicker"
        :initial-query="draftTitle"
        :tint-color="iconColor"
        @update:tint-color="iconColor = $event"
        @select="draftIcon = $event; showHeaderIconPicker = false"
        @close="showHeaderIconPicker = false"
      />

      <!-- Markdown Formatting Toolbar -->
      <div class="mt-3 flex flex-wrap items-center gap-1 rounded-xl border border-base-content/10 bg-base-200/45 px-2 py-1.5">
        <button type="button" class="btn btn-ghost btn-xs btn-circle" title="Heading" @click="insertAtCursor('## ', '', '标题')">
          <Heading2 class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          class="btn btn-ghost btn-xs btn-circle"
          :title="settings.locale === 'zh' ? '放大选中文字字号' : 'Enlarge Text Size'"
          @click="insertAtCursor('<span style=&quot;font-size: 1.4em&quot;>', '</span>', '放大文字')"
        >
          <AArrowUp class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-circle" title="Bold" @click="insertAtCursor('**', '**', '加粗文本')">
          <Bold class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-circle" title="Italic" @click="insertAtCursor('*', '*', '斜体文本')">
          <Italic class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-circle" title="Checklist" @click="insertAtCursor('- [ ] ', '', '待办事项')">
          <CheckSquare class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-circle" title="Quote" @click="insertAtCursor('> ', '', '引用内容')">
          <Quote class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-circle" title="Code" @click="insertAtCursor('`', '`', 'code')">
          <Code class="h-3.5 w-3.5" />
        </button>
        <button type="button" class="btn btn-ghost btn-xs btn-circle" title="Link" @click="insertAtCursor('[', '](https://)', '链接文字')">
          <Link2 class="h-3.5 w-3.5" />
        </button>

        <div class="mx-1 h-4 w-px bg-base-content/15" />

        <button
          type="button"
          class="btn btn-xs gap-1 rounded-full"
          :class="showInlineIconPicker ? 'btn-primary' : 'btn-ghost'"
          @click="showInlineIconPicker = !showInlineIconPicker; showHeaderIconPicker = false"
        >
          <Sparkles class="h-3.5 w-3.5" />
          <span>{{ t.sections.boardInsertIcon }}</span>
        </button>

        <button type="button" class="btn btn-ghost btn-xs gap-1 rounded-full" @click="insertImageByUrl">
          <ImageIcon class="h-3.5 w-3.5" />
          <span>{{ t.sections.boardInsertImage }}</span>
        </button>

        <button
          type="button"
          class="btn btn-ghost btn-xs gap-1 rounded-full"
          @click="fileInputRef?.click()"
        >
          <Upload class="h-3.5 w-3.5" />
          <span>{{ t.sections.boardUploadImage }}</span>
        </button>
        <input
          ref="fileInputRef"
          type="file"
          accept="image/*"
          class="hidden"
          @change="onFileInputChange"
        />
      </div>

      <!-- Optional Inline Icon Picker (Standalone Window) -->
      <IconPicker
        v-if="showInlineIconPicker"
        :tint-color="iconColor"
        @update:tint-color="iconColor = $event"
        @select="onSelectInlineIcon"
        @close="showInlineIconPicker = false"
      />

      <!-- Editor & Live Preview Area -->
      <div
        class="mt-3 grid min-h-72 flex-1 gap-3 overflow-hidden"
        :class="viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'"
      >
        <textarea
          v-if="viewMode !== 'preview'"
          ref="textareaRef"
          v-model="draftMarkdown"
          class="textarea textarea-bordered h-full min-h-64 w-full resize-none font-mono text-xs leading-relaxed"
          :placeholder="`## icon[lucide:sparkles] 今日看板\n- [ ] 待办事项\n- [x] 已完成事项\n\n支持 **加粗**、[链接](https://example.com) 与 ![图片](url)`"
          @paste="onPaste"
        />

        <div
          v-if="viewMode !== 'edit'"
          class="md-board h-full min-h-64 overflow-y-auto rounded-2xl border border-base-content/10 bg-base-200/35 p-3.5"
        >
          <div v-if="renderedHtml" v-html="renderedHtml" />
          <div v-else class="flex h-full items-center justify-center text-xs opacity-45">
            {{ t.sections.boardPlaceholder }}
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-base-content/10">
        <span class="text-[11px] opacity-60">{{ t.sections.boardPasteHint }}</span>
        <div class="flex items-center gap-2">
          <button type="button" class="btn btn-ghost btn-sm rounded-full" @click="emit('close')">
            {{ t.form.cancel }}
          </button>
          <button type="button" class="btn btn-primary btn-sm rounded-full px-5" @click="saveAndClose">
            {{ t.form.save }}
          </button>
        </div>
      </div>
    </div>

    <form method="dialog" class="modal-backdrop" @click="emit('close')">
      <button type="button">close</button>
    </form>
  </dialog>
</template>
