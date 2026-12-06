<script setup lang="ts">
import {
  BookOpen,
  Briefcase,
  Cloud,
  Film,
  FlaskConical,
  Folder,
  Gamepad2,
  Globe,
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
import { type Component, computed } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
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

const resolvedUrl = computed(() => {
  const n = spec.value.base
  if (n.startsWith('http://') || n.startsWith('https://') || n.startsWith('data:')) {
    return resolveDisplayIconUrl(props.name, effectiveFg.value)
  }
  if (!ICON_MAP[n] && !ICON_MAP[n.toLowerCase()] && n.includes(':')) {
    const colonIdx = n.indexOf(':')
    const prefix = n.slice(0, colonIdx)
    const icon = n.slice(colonIdx + 1)
    if (prefix && icon && /^[a-z0-9_.-]+$/i.test(prefix) && /^[a-z0-9_.-]+$/i.test(icon)) {
      const autoColor =
        spec.value.fg || (!isMulticolorIconPrefix(prefix) ? effectiveFg.value : '')
      const colorParam = autoColor ? `?color=${encodeURIComponent(autoColor)}` : ''
      return `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(icon)}.svg${colorParam}`
    }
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
