<script setup lang="ts">
import {
  ArrowRightLeft,
  CircleDot,
  Copy,
  Download,
  Image,
  Mic,
  MicOff,
  Square,
  Trash2,
  Video,
  Wrench,
  X,
} from 'lucide-vue-next'
import { onBeforeUnmount, ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t, pushToast } = useNavigationStore()
const activeTab = ref<'recorder' | 'converter' | 'speech'>('recorder')

// ==========================================
// 1. Screen Recorder (MediaRecorder API)
// ==========================================
const includeAudio = ref(true)
const isRecording = ref(false)
const recordSeconds = ref(0)
const recordedUrl = ref<string | null>(null)
let mediaRecorder: MediaRecorder | null = null
let recordedChunks: Blob[] = []
let recordTimer: number | null = null

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: includeAudio.value,
    })
    if (recordedUrl.value) {
      URL.revokeObjectURL(recordedUrl.value)
      recordedUrl.value = null
    }
    recordedChunks = []
    mediaRecorder = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm',
    })
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunks.push(e.data)
    }
    let unmounted = false
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop())
      isRecording.value = false
      if (recordTimer) {
        clearInterval(recordTimer)
        recordTimer = null
      }
      if (!unmounted && !isComponentUnmounted) {
        if (recordedUrl.value) URL.revokeObjectURL(recordedUrl.value)
        const blob = new Blob(recordedChunks, { type: 'video/webm' })
        recordedUrl.value = URL.createObjectURL(blob)
      }
      unmounted = true
    }
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      if (isRecording.value) stopRecording()
    })

    recordSeconds.value = 0
    isRecording.value = true
    mediaRecorder.start(250)
    recordTimer = window.setInterval(() => {
      recordSeconds.value += 1
    }, 1000)
  } catch {
    isRecording.value = false
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop()
  }
}

function downloadRecording() {
  if (!recordedUrl.value) return
  const a = document.createElement('a')
  a.href = recordedUrl.value
  a.download = `navi-daisy-recording-${Date.now()}.webm`
  a.click()
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0')
  const s = (sec % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

// ==========================================
// 2. Format Converter (Image + Data)
// ==========================================
const imageFileName = ref('')
const imageDataUrl = ref('')
const targetMime = ref<'image/webp' | 'image/png' | 'image/jpeg'>('image/webp')
const imageQuality = ref(0.88)

function onImageSelected(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  imageFileName.value = file.name.replace(/\.[^.]+$/, '')
  const reader = new FileReader()
  reader.onload = () => {
    imageDataUrl.value = String(reader.result || '')
  }
  reader.readAsDataURL(file)
}

function convertAndDownloadImage() {
  if (!imageDataUrl.value) return
  const img = new window.Image()
  img.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (targetMime.value === 'image/jpeg') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.drawImage(img, 0, 0)
    const ext = targetMime.value.split('/')[1]
    const outUrl = canvas.toDataURL(targetMime.value, imageQuality.value)
    const a = document.createElement('a')
    a.href = outUrl
    a.download = `${imageFileName.value || 'converted'}.${ext}`
    a.click()
    pushToast(`Converted to .${ext}`, 'success')
  }
  img.src = imageDataUrl.value
}

const dataInput = ref('')
const dataOutput = ref('')

function runDataTransform(kind: 'json-pretty' | 'json-min' | 'b64-enc' | 'b64-dec' | 'url-enc' | 'url-dec') {
  try {
    const v = dataInput.value
    switch (kind) {
      case 'json-pretty':
        dataOutput.value = JSON.stringify(JSON.parse(v), null, 2)
        break
      case 'json-min':
        dataOutput.value = JSON.stringify(JSON.parse(v))
        break
      case 'b64-enc':
        dataOutput.value = btoa(unescape(encodeURIComponent(v)))
        break
      case 'b64-dec':
        dataOutput.value = decodeURIComponent(escape(atob(v)))
        break
      case 'url-enc':
        dataOutput.value = encodeURIComponent(v)
        break
      case 'url-dec':
        dataOutput.value = decodeURIComponent(v)
        break
    }
  } catch (err) {
    dataOutput.value = `Error: ${err instanceof Error ? err.message : String(err)}`
  }
}

// ==========================================
// 3. Speech to Text (Web Speech API)
// ==========================================
interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  onresult: ((e: { resultIndex?: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
}

let isComponentUnmounted = false

const SpeechCtor =
  typeof window !== 'undefined'
    ? ((window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
    : undefined

const speechSupported = Boolean(SpeechCtor)
const speechLang = ref<'zh-CN' | 'en-US'>('zh-CN')
const isListening = ref(false)
const transcript = ref('')
const interimTranscript = ref('')
let recognition: SpeechRecognitionLike | null = null

function startSpeech() {
  if (!SpeechCtor) return
  recognition = new (SpeechCtor as new () => SpeechRecognitionLike)()
  recognition.continuous = true
  recognition.interimResults = true
  recognition.lang = speechLang.value

  recognition.onresult = (event) => {
    let interim = ''
    const startIdx = typeof event.resultIndex === 'number' ? event.resultIndex : 0
    for (let i = startIdx; i < event.results.length; i++) {
      const res = event.results[i]
      if (!res) continue
      if (res.isFinal) {
        transcript.value += res[0].transcript
      } else {
        interim += res[0].transcript
      }
    }
    interimTranscript.value = interim
  }
  recognition.onerror = () => {
    isListening.value = false
  }
  recognition.onend = () => {
    isListening.value = false
    interimTranscript.value = ''
  }

  isListening.value = true
  recognition.start()
}

function stopSpeech() {
  recognition?.stop()
  isListening.value = false
}

async function copyTranscript() {
  if (!transcript.value) return
  await navigator.clipboard.writeText(transcript.value)
  pushToast('Copied!', 'success')
}

onBeforeUnmount(() => {
  isComponentUnmounted = true
  if (recordTimer) {
    clearInterval(recordTimer)
    recordTimer = null
  }
  stopRecording()
  stopSpeech()
  if (recordedUrl.value) {
    URL.revokeObjectURL(recordedUrl.value)
    recordedUrl.value = ''
  }
})
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box max-w-3xl rounded-2xl border border-base-content/15 bg-base-100/95 shadow-2xl backdrop-blur-xl">
      <div class="mb-4 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <Wrench class="h-5 w-5 text-primary" />
          <h3 class="text-lg font-bold">{{ t.tools.title }}</h3>
        </div>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" @click="emit('close')">
          <X class="h-4 w-4" />
        </button>
      </div>

      <!-- Tool Tabs -->
      <div role="tablist" class="tabs tabs-box mb-5">
        <button
          type="button"
          role="tab"
          class="tab gap-1.5"
          :class="{ 'tab-active': activeTab === 'recorder' }"
          @click="activeTab = 'recorder'"
        >
          <Video class="h-4 w-4" />
          {{ t.tools.tabRecorder }}
        </button>
        <button
          type="button"
          role="tab"
          class="tab gap-1.5"
          :class="{ 'tab-active': activeTab === 'converter' }"
          @click="activeTab = 'converter'"
        >
          <ArrowRightLeft class="h-4 w-4" />
          {{ t.tools.tabConverter }}
        </button>
        <button
          type="button"
          role="tab"
          class="tab gap-1.5"
          :class="{ 'tab-active': activeTab === 'speech' }"
          @click="activeTab = 'speech'"
        >
          <Mic class="h-4 w-4" />
          {{ t.tools.tabSpeech }}
        </button>
      </div>

      <!-- 1. Screen Recorder -->
      <div v-if="activeTab === 'recorder'" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-base-200/60 p-4">
          <label class="flex cursor-pointer items-center gap-2 text-sm">
            <input
              v-model="includeAudio"
              type="checkbox"
              class="checkbox checkbox-primary checkbox-sm"
              :disabled="isRecording"
            />
            <span>{{ t.tools.includeAudio }}</span>
          </label>

          <div class="flex items-center gap-2">
            <span v-if="isRecording" class="badge badge-error gap-1.5 animate-pulse">
              <CircleDot class="h-3 w-3" />
              {{ t.tools.recording }} {{ formatSeconds(recordSeconds) }}
            </span>

            <button
              v-if="!isRecording"
              type="button"
              class="btn btn-primary btn-sm gap-1.5"
              @click="startRecording"
            >
              <Video class="h-4 w-4" />
              {{ t.tools.startRecord }}
            </button>
            <button
              v-else
              type="button"
              class="btn btn-error btn-sm gap-1.5"
              @click="stopRecording"
            >
              <Square class="h-3.5 w-3.5" />
              {{ t.tools.stopRecord }}
            </button>
          </div>
        </div>

        <div v-if="recordedUrl" class="space-y-3">
          <video
            :src="recordedUrl"
            controls
            class="max-h-72 w-full rounded-xl border border-base-content/10 bg-black"
          />
          <div class="flex justify-end">
            <button type="button" class="btn btn-success btn-sm gap-1.5" @click="downloadRecording">
              <Download class="h-4 w-4" />
              {{ t.tools.downloadVideo }}
            </button>
          </div>
        </div>
      </div>

      <!-- 2. Format Converter -->
      <div v-else-if="activeTab === 'converter'" class="space-y-5">
        <!-- Image Converter -->
        <div class="rounded-2xl border border-base-content/10 bg-base-200/40 p-4 space-y-3">
          <div class="flex items-center gap-2 text-sm font-semibold">
            <Image class="h-4 w-4 text-primary" />
            {{ t.tools.imageConvert }}
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <label class="btn btn-outline btn-sm gap-2">
              <Image class="h-4 w-4" />
              {{ t.tools.selectImage }}
              <input type="file" accept="image/*" class="hidden" @change="onImageSelected" />
            </label>

            <select v-model="targetMime" class="select select-bordered select-sm">
              <option value="image/webp">WebP</option>
              <option value="image/png">PNG</option>
              <option value="image/jpeg">JPEG</option>
            </select>

            <div class="flex items-center gap-2 text-xs">
              <span>{{ t.tools.quality }}: {{ Math.round(imageQuality * 100) }}%</span>
              <input
                v-model.number="imageQuality"
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                class="range range-primary range-xs w-24"
              />
            </div>

            <button
              type="button"
              class="btn btn-primary btn-sm ml-auto gap-1.5"
              :disabled="!imageDataUrl"
              @click="convertAndDownloadImage"
            >
              <Download class="h-4 w-4" />
              {{ t.tools.convertAndDownload }}
            </button>
          </div>

          <div v-if="imageDataUrl" class="flex items-center gap-3 pt-1">
            <img :src="imageDataUrl" alt="preview" class="h-16 w-16 rounded-lg object-cover border" />
            <span class="text-xs opacity-70 truncate">{{ imageFileName }}</span>
          </div>
        </div>

        <!-- Text / Data Converter -->
        <div class="rounded-2xl border border-base-content/10 bg-base-200/40 p-4 space-y-3">
          <div class="text-sm font-semibold">{{ t.tools.dataConvert }}</div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <textarea
              v-model="dataInput"
              rows="4"
              class="textarea textarea-bordered font-mono text-xs w-full"
              placeholder='{"hello":"navi-daisy"}'
            />
            <textarea
              :value="dataOutput"
              readonly
              rows="4"
              class="textarea textarea-bordered font-mono text-xs w-full bg-base-100"
              placeholder="Output..."
            />
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" class="btn btn-xs btn-soft btn-primary" @click="runDataTransform('json-pretty')">
              JSON Format
            </button>
            <button type="button" class="btn btn-xs btn-soft btn-primary" @click="runDataTransform('json-min')">
              JSON Minify
            </button>
            <button type="button" class="btn btn-xs btn-soft btn-secondary" @click="runDataTransform('b64-enc')">
              Base64 Encode
            </button>
            <button type="button" class="btn btn-xs btn-soft btn-secondary" @click="runDataTransform('b64-dec')">
              Base64 Decode
            </button>
            <button type="button" class="btn btn-xs btn-soft btn-accent" @click="runDataTransform('url-enc')">
              URL Encode
            </button>
            <button type="button" class="btn btn-xs btn-soft btn-accent" @click="runDataTransform('url-dec')">
              URL Decode
            </button>
          </div>
        </div>
      </div>

      <!-- 3. Speech to Text -->
      <div v-else class="space-y-4">
        <div v-if="!speechSupported" class="alert alert-warning text-xs">
          <span>{{ t.tools.speechUnsupported }}</span>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <select v-model="speechLang" class="select select-bordered select-sm">
            <option value="zh-CN">中文（普通话）</option>
            <option value="en-US">English (US)</option>
          </select>

          <div class="flex items-center gap-2">
            <button
              v-if="!isListening"
              type="button"
              class="btn btn-primary btn-sm gap-1.5"
              :disabled="!speechSupported"
              @click="startSpeech"
            >
              <Mic class="h-4 w-4" />
              {{ t.tools.speechStart }}
            </button>
            <button
              v-else
              type="button"
              class="btn btn-error btn-sm gap-1.5 animate-pulse"
              @click="stopSpeech"
            >
              <MicOff class="h-4 w-4" />
              {{ t.tools.speechStop }}
            </button>
          </div>
        </div>

        <textarea
          v-model="transcript"
          rows="6"
          class="textarea textarea-bordered w-full text-sm"
          :placeholder="interimTranscript || '...'"
        />

        <div class="flex items-center justify-between">
          <span class="text-xs opacity-60">{{ transcript.length }} chars</span>
          <div class="flex gap-2">
            <button type="button" class="btn btn-ghost btn-xs gap-1" @click="transcript = ''">
              <Trash2 class="h-3.5 w-3.5" />
              {{ t.tools.clearText }}
            </button>
            <button type="button" class="btn btn-primary btn-xs gap-1" @click="copyTranscript">
              <Copy class="h-3.5 w-3.5" />
              {{ t.tools.copyText }}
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
