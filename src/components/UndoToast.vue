<script setup lang="ts">
import { Undo2 } from 'lucide-vue-next'
import { useNavigationStore } from '../composables/useNavigationStore'

const { toasts, undoStack, t, undoLastAction } = useNavigationStore()

function alertClass(type: 'info' | 'success' | 'warning' | 'error') {
  switch (type) {
    case 'success':
      return 'alert-success'
    case 'warning':
      return 'alert-warning'
    case 'error':
      return 'alert-error'
    default:
      return 'alert-info'
  }
}
</script>

<template>
  <div class="toast toast-end toast-bottom z-[1050]">
    <div
      v-for="notice in toasts"
      :key="notice.id"
      role="alert"
      class="alert alert-soft shadow-lg border border-base-content/10 py-2.5 text-sm"
      :class="alertClass(notice.type)"
    >
      <span>{{ notice.message }}</span>
      <button
        v-if="notice.canUndo && undoStack.length > 0"
        type="button"
        class="btn btn-xs btn-neutral gap-1"
        @click="undoLastAction"
      >
        <Undo2 class="h-3 w-3" />
        {{ t.toast.undo }}
      </button>
    </div>
  </div>
</template>
