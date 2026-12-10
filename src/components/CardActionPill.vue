<script setup lang="ts">
import { ChevronRight, Ellipsis } from 'lucide-vue-next'
import { ref } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'

/**
 * Top-right card action pill.
 * - Desktop (sm+): the slot content is always rendered (hover-reveal opacity comes from the passed-in classes).
 * - Mobile: collapsed to a single round toggle button; tap to expand/collapse the actions.
 *   (Expanded state is controlled only by the toggle so teleported popovers keep a stable anchor.)
 */
const { settings } = useNavigationStore()
const expanded = ref(false)
</script>

<template>
  <div class="max-w-[calc(100%-1.25rem)]">
    <div
      class="min-w-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      :class="expanded ? 'flex' : 'hidden sm:flex'"
    >
      <slot />
    </div>
    <button
      type="button"
      class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 shrink-0 sm:hidden"
      :class="expanded ? 'bg-primary/15 text-primary' : 'opacity-80'"
      :aria-expanded="expanded"
      :aria-label="
        expanded
          ? settings.locale === 'zh' ? '收起卡片菜单' : 'Collapse card menu'
          : settings.locale === 'zh' ? '展开卡片菜单' : 'Expand card menu'
      "
      @click.stop="expanded = !expanded"
    >
      <ChevronRight v-if="expanded" class="h-3.5 w-3.5" />
      <Ellipsis v-else class="h-3.5 w-3.5" />
    </button>
  </div>
</template>
