<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { reactive, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavCategory } from '../types/navigation'

const props = defineProps<{
  open: boolean
  editingCategory: NavCategory | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t, addCategory, updateCategory, deleteCategory } = useNavigationStore()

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

        <div class="flex flex-wrap gap-1.5">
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
