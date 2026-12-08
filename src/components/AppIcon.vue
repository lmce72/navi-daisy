<script setup lang="ts">
import {
  BookOpen,
  Briefcase,
  Cloud,
  FileText,
  Film,
  FlaskConical,
  Folder,
  Gamepad2,
  Globe,
  Inbox,
  LayoutDashboard,
  Leaf,
  MessageSquare,
  Moon,
  Orbit,
  Palette,
  Search,
  Sigma,
  Sparkles,
  Square,
  Star,
  Sunset,
  User,
  Waves,
  Wrench,
  Zap,
} from 'lucide-vue-next'
import { type Component, computed, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import {
  buildInlineSvgDataUri,
  fetchIconifyBatch,
  parseIconifyUrl,
} from '../utils/iconifyCache'
import { contrastBwForHex, isMulticolorIconPrefix, parseIconSpec, resolveDisplayIconUrl } from '../utils/iconStyle'

const props = defineProps<{
  name?: string
  sizeClass?: string
  colorHex?: string
}>()

const { effectiveGlassPrimaryHex } = useNavigationStore()

const ICON_MAP: Record<string, Component> = {
  sparkles: Sparkles,
  moon: Moon,
  waves: Waves,
  sunset: Sunset,
  leaf: Leaf,
  square: Square,
  zap: Zap,
  palette: Palette,
  wrench: Wrench,
  folder: Folder,
  'book-open': BookOpen,
  film: Film,
  cloud: Cloud,
  briefcase: Briefcase,
  'gamepad-2': Gamepad2,
  'flask-conical': FlaskConical,
  user: User,
  'message-square': MessageSquare,
  globe: Globe,
  sigma: Sigma,
  search: Search,
  star: Star,
  orbit: Orbit,
  'layout-dashboard': LayoutDashboard,
  'lucide:layout-dashboard': LayoutDashboard,
  inbox: Inbox,
  'lucide:inbox': Inbox,
  'file-text': FileText,
  'lucide:file-text': FileText,
  // Legacy emoji fallback mapping so existing cloud/local configs render as crisp Lucide icons
  '✨': Sparkles,
  '🌌': Moon,
  '🌊': Waves,
  '🌇': Sunset,
  '🌿': Leaf,
  '◻️': Square,
  '⚡': Zap,
  '🎨': Palette,
  '🧰': Wrench,
  '📁': Folder,
  '📚': BookOpen,
  '🎬': Film,
  '☁️': Cloud,
  '💼': Briefcase,
  '🎮': Gamepad2,
  '🧪': FlaskConical,
  '👤': User,
  '💬': MessageSquare,
  '🌍': Globe,
  '📐': Sigma,
  '🔍': Search,
  '🌟': Star,
}

const spec = computed(() => parseIconSpec(props.name))

const effectiveFg = computed(() => {
  if (spec.value.fg) return spec.value.fg
  if (spec.value.bg) return contrastBwForHex(spec.value.bg)
  return props.colorHex || effectiveGlassPrimaryHex.value
})

const iconifyRev = ref(0)

const iconifyTarget = computed<{ iconId: string; tint: string } | null>(() => {
  const n = spec.value.base
  if (!n) return null
  if (n.startsWith('http://') || n.startsWith('https://')) {
    const resolved = resolveDisplayIconUrl(props.name, effectiveFg.value)
    const parsed = parseIconifyUrl(resolved)
    if (parsed) {
      return {
        iconId: parsed.iconId,
        tint: parsed.color || (!isMulticolorIconPrefix(parsed.prefix) ? effectiveFg.value : ''),
      }
    }
    return null
  }
  if (!ICON_MAP[n] && !ICON_MAP[n.toLowerCase()] && n.includes(':')) {
    const colonIdx = n.indexOf(':')
    const prefix = n.slice(0, colonIdx)
    const icon = n.slice(colonIdx + 1)
    if (prefix && icon && /^[a-z0-9_.-]+$/i.test(prefix) && /^[a-z0-9_.-]+$/i.test(icon)) {
      return {
        iconId: `${prefix}:${icon}`,
        tint: spec.value.fg || (!isMulticolorIconPrefix(prefix) ? effectiveFg.value : ''),
      }
    }
  }
  return null
})

watch(
  iconifyTarget,
  async (target) => {
    if (!target) return
    if (buildInlineSvgDataUri(target.iconId, target.tint)) return
    await fetchIconifyBatch([target.iconId])
    iconifyRev.value += 1
  },
  { immediate: true },
)

const resolvedUrl = computed(() => {
  void iconifyRev.value
  const target = iconifyTarget.value
  if (target) {
    const cached = buildInlineSvgDataUri(target.iconId, target.tint)
    if (cached) return cached
    // While batch JSON loads, return empty so component renders crisp Lucide fallback instead of firing rate-limited .svg requests
    return ''
  }
  const n = spec.value.base
  if (n.startsWith('http://') || n.startsWith('https://') || n.startsWith('data:')) {
    return resolveDisplayIconUrl(props.name, effectiveFg.value)
  }
  return ''
})

const resolvedComponent = computed<Component>(() => {
  const key = spec.value.base || 'folder'
  return ICON_MAP[key] || ICON_MAP[key.toLowerCase()] || Folder
})
</script>

<template>
  <span
    v-if="spec.bg"
    class="inline-flex shrink-0 items-center justify-center rounded-full p-1 shadow-xs"
    :style="{ backgroundColor: spec.bg, color: spec.fg || contrastBwForHex(spec.bg) }"
  >
    <img
      v-if="resolvedUrl"
      :src="resolvedUrl"
      alt=""
      class="shrink-0 object-contain"
      :class="sizeClass || 'h-4 w-4'"
    />
    <component
      :is="resolvedComponent"
      v-else
      class="shrink-0"
      :class="sizeClass || 'h-4 w-4'"
      :style="{ color: spec.fg || contrastBwForHex(spec.bg) }"
    />
  </span>
  <img
    v-else-if="resolvedUrl"
    :src="resolvedUrl"
    alt=""
    class="shrink-0 object-contain"
    :class="sizeClass || 'h-4 w-4'"
  />
  <component
    :is="resolvedComponent"
    v-else
    class="shrink-0"
    :class="sizeClass || 'h-4 w-4'"
    :style="spec.fg ? { color: spec.fg } : undefined"
  />
</template>
