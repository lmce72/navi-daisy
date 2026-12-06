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

const { t, addCategory, updateCategory, deleteCategory } = useNavigationStore()

const showIconPicker = ref(false)
const quickEmojis = ['⚡', '✨', '🎨', '🧰', '📚', '🎬', '☁️', '💼', '🎮', '🧪']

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
    } else {
      form.name = ''
      form.icon = '📁'
    }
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

        <label class="floating-label mui-field block">
          <span>{{ t.form.categoryIcon }}</span>
          <input
            v-model="form.icon"
            type="text"
            class="input input-bordered w-full"
            :placeholder="t.form.categoryIcon"
          />
        </label>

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
          <button
            type="button"
            class="btn btn-ghost btn-xs gap-1 text-primary ml-auto"
            @click="showIconPicker = !showIconPicker"
          >
            <Sparkles class="h-3.5 w-3.5" />
            <span>{{ showIconPicker ? t.iconPicker.close : t.iconPicker.open }}</span>
          </button>
        </div>

        <IconPicker
          v-if="showIconPicker"
          :initial-query="form.name"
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
