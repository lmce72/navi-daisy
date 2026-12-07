<script setup lang="ts">
import { LayoutGrid, Orbit, Search, X } from 'lucide-vue-next'
import { ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import AppIcon from './AppIcon.vue'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { settings, profiles, activeProfile, t, selectProfile } = useNavigationStore()

const selectedProfileId = ref<string>(activeProfile.value.id)
const selectedPureSearch = ref<boolean>(settings.value.pureSearchMode)
const rememberChoice = ref<boolean>(settings.value.rememberStartup)

function confirmAndEnter() {
  selectProfile(selectedProfileId.value)
  settings.value.pureSearchMode = selectedPureSearch.value
  settings.value.rememberStartup = rememberChoice.value
  emit('close')
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }" @keydown.esc="emit('close')">
    <div class="modal-box relative max-w-xl rounded-3xl border border-base-content/15 bg-base-100/95 p-6 shadow-2xl backdrop-blur-xl">
      <button
        type="button"
        class="btn btn-ghost btn-sm btn-circle absolute top-4 right-4"
        @click="emit('close')"
      >
        <X class="h-4 w-4" />
      </button>

      <div class="text-center">
        <div
          class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-content shadow-md"
        >
          <Orbit class="h-6 w-6" />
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

      <!-- Atmosphere Profile Picker -->
      <div class="mt-5">
        <div class="mb-2 text-xs font-semibold uppercase tracking-wider opacity-65">
          {{ t.ambientMode }}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button
            v-for="prof in profiles"
            :key="prof.id"
            type="button"
            class="btn btn-sm justify-start gap-1.5"
            :class="selectedProfileId === prof.id ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="selectedProfileId = prof.id"
          >
            <AppIcon :name="prof.icon" size-class="h-3.5 w-3.5" />
            <span class="truncate">{{ prof.name }}</span>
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
    <form method="dialog" class="modal-backdrop" @click="emit('close')">
      <button type="button">close</button>
    </form>
  </dialog>
</template>
