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
import { parseIconSpec } from '../utils/iconStyle'

const props = defineProps<{
  name?: string
  sizeClass?: string
}>()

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

const resolvedUrl = computed(() => {
  const n = spec.value.base
  if (n.startsWith('http://') || n.startsWith('https://') || n.startsWith('data:')) {
    return n
  }
  if (!ICON_MAP[n] && !ICON_MAP[n.toLowerCase()] && n.includes(':')) {
    const colonIdx = n.indexOf(':')
    const prefix = n.slice(0, colonIdx)
    const icon = n.slice(colonIdx + 1)
    if (prefix && icon && /^[a-z0-9_.-]+$/i.test(prefix) && /^[a-z0-9_.-]+$/i.test(icon)) {
      const colorParam = spec.value.fg ? `?color=${encodeURIComponent(spec.value.fg)}` : ''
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
    :style="{ backgroundColor: spec.bg, color: spec.fg || undefined }"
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
      :style="spec.fg ? { color: spec.fg } : undefined"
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
