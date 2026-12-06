<script setup lang="ts">
import { Globe } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { peekSmartFaviconSync, resolveSmartFavicon } from '../utils/faviconCache'
import { contrastBwForHex, iconImgStyle, parseIconSpec } from '../utils/iconStyle'

const props = defineProps<{
  icon?: string
  url?: string
  imgClass?: string
  tone?: 'solid' | 'glass'
}>()

const { effectivePrimaryHex, effectiveGlassPrimaryHex } = useNavigationStore()

const accentHex = computed(() =>
  props.tone === 'glass' ? effectiveGlassPrimaryHex.value : effectivePrimaryHex.value,
)

const imgStyle = computed(() => iconImgStyle(props.icon))
const fallbackColor = computed(() => {
  const spec = parseIconSpec(props.icon)
  if (spec.fg) return spec.fg
  if (spec.bg) return contrastBwForHex(spec.bg)
  return accentHex.value
})

const resolvedSrc = ref<string>('')
const useFallback = ref<boolean>(false)

let resolveSeq = 0

async function loadIcon() {
  const seq = ++resolveSeq
  const syncHit = peekSmartFaviconSync(props.icon, props.url, accentHex.value)
  if (syncHit) {
    if (syncHit.kind === 'img') {
      resolvedSrc.value = syncHit.src
      useFallback.value = false
    } else {
      resolvedSrc.value = ''
      useFallback.value = true
    }
    return
  }

  // Show clean unified fallback placeholder while resolving from IndexedDB / Worker
  resolvedSrc.value = ''
  useFallback.value = true

  const result = await resolveSmartFavicon(props.icon, props.url, accentHex.value)
  if (seq !== resolveSeq) return
  if (result.kind === 'img') {
    resolvedSrc.value = result.src
    useFallback.value = false
  } else {
    resolvedSrc.value = ''
    useFallback.value = true
  }
}

watch(
  () => [props.icon, props.url, accentHex.value] as const,
  () => {
    void loadIcon()
  },
  { immediate: true },
)

function onImgError() {
  resolvedSrc.value = ''
  useFallback.value = true
}
</script>

<template>
  <img
    v-if="resolvedSrc && !useFallback"
    :src="resolvedSrc"
    alt=""
    :class="imgClass || 'h-4 w-4 rounded object-contain'"
    :style="imgStyle"
    loading="lazy"
    @error="onImgError"
  />
  <Globe
    v-else
    class="shrink-0"
    :class="imgClass || 'h-4 w-4'"
    :style="{ color: fallbackColor }"
  />
</template>
