<script setup lang="ts">
import { Compass, LayoutGrid, Search, Sparkles } from 'lucide-vue-next'
import { ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { AmbientScene } from '../types/navigation'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { settings, t, setAmbientScene } = useNavigationStore()

const selectedScene = ref<AmbientScene>(settings.value.ambientScene)
const selectedPureSearch = ref<boolean>(settings.value.pureSearchMode)
const rememberChoice = ref<boolean>(settings.value.rememberStartup)

const scenes: AmbientScene[] = ['aurora', 'midnight', 'sunset', 'ocean', 'forest', 'none']

function confirmAndEnter() {
  setAmbientScene(selectedScene.value)
  settings.value.pureSearchMode = selectedPureSearch.value
  settings.value.rememberStartup = rememberChoice.value
  emit('close')
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box max-w-xl rounded-3xl border border-base-content/10 p-6 shadow-2xl">
      <div class="text-center">
        <div
          class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-content shadow-md"
        >
          <Compass class="h-6 w-6" />
        </div>
        <h3 class="text-xl font-bold">{{ t.startup.title }}</h3>
        <p class="mt-1 text-xs opacity-65">{{ t.startup.subtitle }}</p>
      </div>

      <!-- Mode Selection: Full Nav vs Pure Search -->
      <div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          class="rounded-2xl border p-4 text-left transition-all"
          :class="
            !selectedPureSearch
              ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
              : 'border-base-content/15 hover:border-base-content/35'
          "
          @click="selectedPureSearch = false"
        >
          <LayoutGrid class="mb-2 h-5 w-5 text-primary" />
          <div class="text-sm font-semibold">{{ t.startup.fullNavCard }}</div>
          <p class="mt-1 text-xs opacity-70">{{ t.startup.fullNavDesc }}</p>
        </button>

        <button
          type="button"
          class="rounded-2xl border p-4 text-left transition-all"
          :class="
            selectedPureSearch
              ? 'border-secondary bg-secondary/10 ring-2 ring-secondary/30'
              : 'border-base-content/15 hover:border-base-content/35'
          "
          @click="selectedPureSearch = true"
        >
          <Search class="mb-2 h-5 w-5 text-secondary" />
          <div class="text-sm font-semibold">{{ t.startup.pureSearchCard }}</div>
          <p class="mt-1 text-xs opacity-70">{{ t.startup.pureSearchDesc }}</p>
        </button>
      </div>

      <!-- Atmosphere Picker -->
      <div class="mt-5">
        <div class="mb-2 text-xs font-semibold uppercase tracking-wider opacity-65">
          {{ t.ambientMode }}
        </div>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="scene in scenes"
            :key="scene"
            type="button"
            class="btn btn-sm justify-start gap-1.5"
            :class="selectedScene === scene ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="selectedScene = scene"
          >
            <Sparkles class="h-3.5 w-3.5" />
            <span class="truncate">{{ t.ambientNames[scene] }}</span>
          </button>
        </div>
      </div>

      <!-- Remember Checkbox & Enter -->
      <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label class="flex cursor-pointer items-center gap-2 text-xs">
          <input
            v-model="rememberChoice"
            type="checkbox"
            class="checkbox checkbox-primary checkbox-sm"
          />
          <span>{{ t.startup.remember }}</span>
        </label>

        <button type="button" class="btn btn-primary px-6" @click="confirmAndEnter">
          {{ t.startup.enter }}
        </button>
      </div>
    </div>
  </dialog>
</template>
