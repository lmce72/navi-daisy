<script setup lang="ts">
import { Sparkles, X } from 'lucide-vue-next'
import { reactive, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavCategory } from '../types/navigation'
import IconPicker from './IconPicker.vue'

const props = defineProps<{
  open: boolean
  editingCategory: NavCategory | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { activeProfile, t, addCategory, updateCategory, deleteCategory } = useNavigationStore()

const showIconPicker = ref(false)
const iconColor = ref<string>(activeProfile.value.accentColor || '#4c78dd')
const quickEmojis = ['⚡', '✨', '🎨', '🧰', '📚', '🎬', '☁️', '💼', '🎮', '🧪']

function extractColorFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    const c = parsed.searchParams.get('color')
    if (c && /^#[0-9a-fA-F]{6}$/.test(c)) return c
  } catch {
    // ignore
  }
  return null
}

function applyColorToIcon(hex: string) {
  iconColor.value = hex
  if (form.icon.startsWith('https://api.iconify.design/')) {
    try {
      const parsed = new URL(form.icon)
      if (!parsed.pathname.startsWith('/logos/')) {
        parsed.searchParams.set('color', hex)
        form.icon = parsed.toString()
      }
    } catch {
      // ignore
    }
  }
}

const form = reactive({
  name: '',
  icon: '📁',
})

watch(
  () => [props.open, props.editingCategory] as const,
  ([isOpen, cat]) => {
    if (!isOpen) return
    if (cat) {
      form.name = cat.name
      form.icon = cat.icon
      iconColor.value = extractColorFromUrl(cat.icon) || activeProfile.value.accentColor || '#4c78dd'
    } else {
      form.name = ''
      form.icon = '📁'
      iconColor.value = activeProfile.value.accentColor || '#4c78dd'
    }
    showIconPicker.value = false
  },
  { immediate: true },
)

function submit() {
  if (!form.name.trim()) return
  if (props.editingCategory) {
    updateCategory(props.editingCategory.id, form.name, form.icon)
  } else {
    addCategory(form.name, form.icon)
  }
  emit('close')
}

function remove() {
  if (!props.editingCategory) return
  if (!window.confirm(t.value.form.confirmDeleteCategory)) return
  deleteCategory(props.editingCategory.id)
  emit('close')
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box max-w-md rounded-2xl border border-base-content/10">
      <div class="mb-4 flex items-center justify-between">
        <h3 class="text-lg font-bold">
          {{ editingCategory ? t.editCategory : t.addCategory }}
        </h3>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" @click="emit('close')">
          <X class="h-4 w-4" />
        </button>
      </div>

      <form class="space-y-4" @submit.prevent="submit">
        <label class="floating-label mui-field block">
          <span>{{ t.form.categoryName }}</span>
          <input
            v-model="form.name"
            type="text"
            class="input input-bordered w-full"
            :placeholder="t.form.categoryName"
            required
          />
        </label>

        <!-- Visual Category Icon Preview + Circular Color Picker -->
        <div class="flex items-center justify-between gap-2 rounded-xl border border-base-content/15 bg-base-200/45 px-3 py-2">
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            @click="showIconPicker = !showIconPicker"
          >
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-base-content/10 bg-base-100 shadow-xs text-lg"
            >
              <img
                v-if="form.icon.startsWith('http')"
                :src="form.icon"
                alt=""
                class="h-5 w-5 object-contain"
              />
              <span v-else>{{ form.icon || '📁' }}</span>
            </span>
            <span class="flex items-center gap-1 text-xs font-medium text-primary truncate">
              <Sparkles class="h-3.5 w-3.5 shrink-0" />
              <span>{{ showIconPicker ? t.iconPicker.close : t.iconPicker.open }}</span>
            </span>
          </button>

          <input
            :value="iconColor"
            type="color"
            class="color-circle h-7 w-7 shrink-0 border-2 border-base-content/20 shadow-xs"
            :title="t.iconPicker.iconColor"
            @input="applyColorToIcon(($event.target as HTMLInputElement).value)"
          />
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="emoji in quickEmojis"
            :key="emoji"
            type="button"
            class="btn btn-sm btn-square"
            :class="form.icon === emoji ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="form.icon = emoji"
          >
            {{ emoji }}
          </button>
        </div>

        <IconPicker
          v-if="showIconPicker"
          :initial-query="form.name"
          :tint-color="iconColor"
          @update:tint-color="applyColorToIcon($event)"
          @select="form.icon = $event"
        />

        <div class="modal-action mt-5 flex items-center justify-between">
          <div>
            <button
              v-if="editingCategory"
              type="button"
              class="btn btn-error btn-soft btn-sm"
              @click="remove"
            >
              {{ t.form.delete }}
            </button>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">
              {{ t.form.cancel }}
            </button>
            <button type="submit" class="btn btn-primary btn-sm px-5">
              {{ t.form.save }}
            </button>
          </div>
        </div>
      </form>
    </div>
    <form method="dialog" class="modal-backdrop" @click="emit('close')">
      <button type="button">close</button>
    </form>
  </dialog>
</template>
