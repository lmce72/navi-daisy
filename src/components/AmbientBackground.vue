<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { getOrCacheBlobUrl } from '../utils/localCache'

const { activeProfile } = useNavigationStore()

const cachedBgImageUrl = ref('')

watch(
  () => activeProfile.value.bgImage,
  async (raw) => {
    const trimmed = (raw || '').trim()
    if (!trimmed) {
      cachedBgImageUrl.value = ''
      return
    }
    // Data URLs are already local; cache remote https:// wallpapers in IndexedDB for instant load
    if (/^https?:\/\//i.test(trimmed)) {
      cachedBgImageUrl.value = trimmed
      const localUrl = await getOrCacheBlobUrl(trimmed)
      if (activeProfile.value.bgImage?.trim() === trimmed) {
        cachedBgImageUrl.value = localUrl
      }
    } else {
      cachedBgImageUrl.value = trimmed
    }
  },
  { immediate: true },
)

const customColorStyle = computed(() => {
  const c1 = activeProfile.value.bgColor || '#111827'
  const c2 = activeProfile.value.bgColor2?.trim()
  if (c2) {
    return { background: `linear-gradient(135deg, ${c1}, ${c2})` }
  }
  return { backgroundColor: c1 }
})

const customImageStyle = computed(() => ({
  backgroundImage: cachedBgImageUrl.value
    ? `url("${cachedBgImageUrl.value}")`
    : undefined,
  filter: activeProfile.value.bgBlur > 0 ? `blur(${activeProfile.value.bgBlur}px)` : undefined,
  transform: activeProfile.value.bgBlur > 0 ? 'scale(1.06)' : undefined,
}))
</script>

<template>
  <div
    v-if="activeProfile.bgType !== 'none'"
    class="pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-opacity duration-500"
    aria-hidden="true"
  >
    <!-- Custom Wallpaper Image -->
    <template v-if="activeProfile.bgType === 'image'">
      <div
        v-if="activeProfile.bgImage"
        class="absolute inset-0 bg-cover bg-center transition-all duration-300"
        :style="customImageStyle"
      />
      <div
        class="absolute inset-0 transition-opacity duration-300"
        :style="{ backgroundColor: `rgba(0, 0, 0, ${(activeProfile.bgDim ?? 20) / 100})` }"
      />
    </template>

    <!-- Custom Solid / Gradient Color -->
    <template v-else-if="activeProfile.bgType === 'color'">
      <div class="absolute inset-0 transition-colors duration-300" :style="customColorStyle" />
    </template>

    <!-- Ambient Mesh Gradients -->
    <template v-else-if="activeProfile.bgType === 'mesh'">
      <template v-if="activeProfile.bgMeshPreset === 'aurora'">
        <div
          class="ambient-orb absolute -top-28 -left-24 h-[34rem] w-[34rem] rounded-full bg-primary/25 blur-3xl"
        />
        <div
          class="ambient-orb-delayed absolute top-1/3 -right-24 h-[30rem] w-[30rem] rounded-full bg-secondary/22 blur-3xl"
        />
        <div
          class="ambient-orb absolute -bottom-24 left-1/3 h-[28rem] w-[28rem] rounded-full bg-accent/18 blur-3xl"
        />
      </template>

      <template v-else-if="activeProfile.bgMeshPreset === 'midnight'">
        <div
          class="absolute inset-0 bg-gradient-to-br from-indigo-950/35 via-slate-900/20 to-fuchsia-950/30"
        />
        <div
          class="ambient-orb absolute top-16 left-1/4 h-96 w-96 rounded-full bg-indigo-500/25 blur-3xl"
        />
        <div
          class="ambient-orb-delayed absolute right-1/4 bottom-16 h-96 w-96 rounded-full bg-purple-500/20 blur-3xl"
        />
      </template>

      <template v-else-if="activeProfile.bgMeshPreset === 'sunset'">
        <div
          class="absolute inset-0 bg-gradient-to-tr from-rose-500/15 via-amber-400/10 to-orange-500/15"
        />
        <div
          class="ambient-orb absolute -top-20 right-1/4 h-[30rem] w-[30rem] rounded-full bg-orange-400/25 blur-3xl"
        />
        <div
          class="ambient-orb-delayed absolute bottom-0 left-1/6 h-[26rem] w-[26rem] rounded-full bg-pink-500/20 blur-3xl"
        />
      </template>

      <template v-else-if="activeProfile.bgMeshPreset === 'ocean'">
        <div
          class="absolute inset-0 bg-gradient-to-b from-cyan-500/15 via-sky-500/10 to-blue-600/15"
        />
        <div
          class="ambient-orb absolute top-10 left-10 h-[28rem] w-[28rem] rounded-full bg-cyan-400/25 blur-3xl"
        />
        <div
          class="ambient-orb-delayed absolute right-10 bottom-10 h-[32rem] w-[32rem] rounded-full bg-blue-500/20 blur-3xl"
        />
      </template>

      <template v-else-if="activeProfile.bgMeshPreset === 'forest'">
        <div
          class="absolute inset-0 bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-lime-500/10"
        />
        <div
          class="ambient-orb absolute -top-16 left-1/3 h-[30rem] w-[30rem] rounded-full bg-emerald-400/25 blur-3xl"
        />
        <div
          class="ambient-orb-delayed absolute right-1/6 bottom-0 h-[28rem] w-[28rem] rounded-full bg-teal-500/20 blur-3xl"
        />
      </template>
    </template>
  </div>
</template>
