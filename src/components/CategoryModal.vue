<script setup lang="ts">
import { Contrast, FolderTree, Plus, RotateCcw, Sparkles, X } from 'lucide-vue-next'
import { reactive, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import type { NavCategory } from '../types/navigation'
import { buildStyledIcon, contrastBwForHex, parseIconSpec } from '../utils/iconStyle'
import AppIcon from './AppIcon.vue'
import IconPicker from './IconPicker.vue'

const props = defineProps<{
  open: boolean
  editingCategory: NavCategory | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const {
  settings,
  activeProfile,
  effectivePrimaryHex,
  t,
  addCategory,
  updateCategory,
  deleteCategory,
} = useNavigationStore()

const showIconPicker = ref(false)
const iconColor = ref<string>('')
const iconBg = ref<string>('')
const quickIcons = [
  'zap',
  'sparkles',
  'palette',
  'wrench',
  'book-open',
  'film',
  'cloud',
  'briefcase',
  'gamepad-2',
  'flask-conical',
]

function applyColorToIcon(hex: string) {
  iconColor.value = hex
  form.icon = buildStyledIcon(form.icon || 'folder', { bg: iconBg.value, fg: hex })
}

function applyBgToIcon(hex: string) {
  iconBg.value = hex
  form.icon = buildStyledIcon(form.icon || 'folder', { bg: hex, fg: iconColor.value })
}

function clearIconBg() {
  iconBg.value = ''
  form.icon = buildStyledIcon(form.icon || 'folder', { bg: '', fg: iconColor.value })
}

function resetIconColors() {
  iconBg.value = ''
  iconColor.value = ''
  form.icon = buildStyledIcon(form.icon || 'folder', { bg: '', fg: '' })
}

function autoContrastBw() {
  const targetBg = iconBg.value || activeProfile.value.accentColor || '#1e293b'
  const bw = contrastBwForHex(targetBg)
  applyColorToIcon(bw)
}

function selectBaseIcon(nextIcon: string) {
  const nextParsed = parseIconSpec(nextIcon)
  const fgToUse = nextParsed.fg || iconColor.value
  form.icon = buildStyledIcon(nextParsed.base || nextIcon, {
    bg: iconBg.value,
    fg: fgToUse,
  })
  iconColor.value = fgToUse
}

const form = reactive({
  name: '',
  icon: 'folder',
  subcategories: [] as Array<{ id?: string; name: string; origName?: string; icon?: string; collapsed?: boolean }>,
})
const newSubName = ref('')

function addDraftSubcategory() {
  const trimmed = newSubName.value.trim()
  if (!trimmed) return
  if (form.subcategories.some((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase())) {
    newSubName.value = ''
    return
  }
  form.subcategories.push({ name: trimmed, origName: trimmed, collapsed: false })
  newSubName.value = ''
}

function normalizeDraftSubName(idx: number) {
  const target = form.subcategories[idx]
  if (!target) return
  const trimmed = target.name.trim()
  if (!trimmed) {
    // Prevent accidental empty-string silent deletion: restore previous valid name
    if (target.origName) target.name = target.origName
    return
  }
  const dup = form.subcategories.some(
    (s, i) => i !== idx && s.name.trim().toLowerCase() === trimmed.toLowerCase(),
  )
  if (dup && target.origName) {
    target.name = target.origName
    return
  }
  target.name = trimmed
  target.origName = trimmed
}

function removeDraftSubcategory(idx: number) {
  form.subcategories.splice(idx, 1)
}

watch(
  () => [props.open, props.editingCategory] as const,
  ([isOpen, cat]) => {
    if (!isOpen) return
    newSubName.value = ''
    if (cat) {
      form.name = cat.name
      form.icon = cat.icon
      form.subcategories = (cat.subcategories || []).map((s) => ({
        id: s.id,
        name: s.name,
        origName: s.name,
        icon: s.icon,
        collapsed: s.collapsed,
      }))
      const parsed = parseIconSpec(cat.icon)
      iconBg.value = parsed.bg
      iconColor.value = parsed.fg
    } else {
      form.name = ''
      form.icon = 'folder'
      form.subcategories = []
      iconBg.value = ''
      iconColor.value = ''
    }
    showIconPicker.value = false
  },
  { immediate: true },
)

function submit() {
  if (!form.name.trim()) return
  if (newSubName.value.trim()) {
    addDraftSubcategory()
  }
  if (props.editingCategory) {
    updateCategory(props.editingCategory.id, form.name, form.icon, form.subcategories)
  } else {
    addCategory(form.name, form.icon, form.subcategories)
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
    <div class="modal-box max-w-md rounded-2xl border border-base-content/15 bg-base-100/95 shadow-2xl backdrop-blur-xl">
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

        <!-- Visual Category Icon Preview + Background Color + Icon Color + Auto B/W -->
        <div class="space-y-2 rounded-xl border border-base-content/15 bg-base-200/45 px-3 py-2.5">
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              @click="showIconPicker = !showIconPicker"
            >
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-base-content/10 bg-base-100 shadow-xs"
              >
                <AppIcon
                  :name="form.icon || 'folder'"
                  size-class="h-5 w-5 text-primary"
                  :color-hex="!iconColor ? effectivePrimaryHex : undefined"
                />
              </span>
              <span class="flex items-center gap-1 text-xs font-medium text-primary truncate">
                <Sparkles class="h-3.5 w-3.5 shrink-0" />
                <span>{{ showIconPicker ? t.iconPicker.close : t.iconPicker.open }}</span>
              </span>
            </button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-base-content/10 pt-2 text-xs">
            <!-- Background Color -->
            <div class="flex items-center gap-1.5">
              <span class="opacity-70">{{ settings.locale === 'zh' ? '背景色' : 'Bg' }}</span>
              <input
                :value="iconBg || activeProfile.accentColor || '#4c78dd'"
                type="color"
                class="color-circle h-5 w-5 shrink-0 border border-base-content/25"
                :title="settings.locale === 'zh' ? '图标背景色' : 'Icon background color'"
                @input="applyBgToIcon(($event.target as HTMLInputElement).value)"
              />
              <button
                v-if="iconBg"
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-5 w-5 min-h-0 opacity-65 hover:opacity-100"
                :title="settings.locale === 'zh' ? '清除背景色' : 'Clear background'"
                @click="clearIconBg"
              >
                <X class="h-3 w-3" />
              </button>
            </div>

            <!-- Icon Foreground Color + Auto B/W + Reset -->
            <div class="flex items-center gap-1.5">
              <span class="opacity-70">{{ settings.locale === 'zh' ? '图标色' : 'Icon' }}</span>
              <input
                :value="iconColor || effectivePrimaryHex || activeProfile.accentColor || '#4c78dd'"
                type="color"
                class="color-circle h-5 w-5 shrink-0 border border-base-content/25"
                :title="t.iconPicker.iconColor"
                @input="applyColorToIcon(($event.target as HTMLInputElement).value)"
              />
              <button
                type="button"
                class="btn btn-ghost btn-xs h-6 min-h-0 gap-1 rounded-full border border-base-content/15 px-2 text-xs"
                :title="settings.locale === 'zh' ? '根据背景色自动设黑/白色' : 'Auto black/white for background'"
                @click="autoContrastBw"
              >
                <Contrast class="h-3 w-3" />
                <span>{{ settings.locale === 'zh' ? '自动黑白' : 'Auto B/W' }}</span>
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-xs h-6 min-h-0 gap-1 rounded-full border border-base-content/15 px-2 text-xs"
                :class="{ 'opacity-45': !iconBg && !iconColor }"
                :title="settings.locale === 'zh' ? '恢复默认（跟随强调色）' : 'Reset to default (follow accent)'"
                @click="resetIconColors"
              >
                <RotateCcw class="h-3 w-3" />
                <span>{{ settings.locale === 'zh' ? '恢复默认' : 'Reset' }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="ic in quickIcons"
            :key="ic"
            type="button"
            class="btn btn-sm btn-circle"
            :class="parseIconSpec(form.icon).base === ic ? 'btn-primary' : 'btn-ghost bg-base-200/70'"
            @click="selectBaseIcon(ic)"
          >
            <AppIcon :name="ic" size-class="h-4 w-4" />
          </button>
        </div>

        <IconPicker
          v-if="showIconPicker"
          :initial-query="form.name"
          :tint-color="iconColor"
          @update:tint-color="applyColorToIcon($event)"
          @select="selectBaseIcon($event)"
          @close="showIconPicker = false"
        />

        <!-- Secondary Subcategories Manager (二级分类) -->
        <div class="space-y-2 rounded-xl border border-base-content/15 bg-base-200/40 p-3">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="flex items-center gap-1.5 font-semibold opacity-80">
              <FolderTree class="h-3.5 w-3.5 text-primary" />
              {{ settings.locale === 'zh' ? '二级分类（类内分组，可选）' : 'Subcategories (Optional)' }}
            </span>
            <span v-if="form.subcategories.length > 0" class="badge badge-ghost badge-xs">
              {{ form.subcategories.length }}
            </span>
          </div>

          <div class="join w-full">
            <input
              v-model="newSubName"
              type="text"
              class="input input-bordered input-xs join-item flex-1"
              :placeholder="settings.locale === 'zh' ? '输入二级分类名，如：AI 绘画 / 常用文档…' : 'New subcategory name…'"
              @keydown.enter.prevent="addDraftSubcategory"
            />
            <button
              type="button"
              class="btn btn-primary btn-xs join-item gap-1"
              @click="addDraftSubcategory"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>{{ settings.locale === 'zh' ? '添加' : 'Add' }}</span>
            </button>
          </div>

          <div v-if="form.subcategories.length > 0" class="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
            <div
              v-for="(sub, idx) in form.subcategories"
              :key="sub.id || `draft-sub-${idx}`"
              class="flex items-center gap-1.5 rounded-lg border border-base-content/10 bg-base-100/80 px-2 py-1"
            >
              <input
                v-model="sub.name"
                type="text"
                class="min-w-0 flex-1 bg-transparent text-xs font-medium outline-none"
                @blur="normalizeDraftSubName(idx)"
              />
              <button
                type="button"
                class="btn btn-ghost btn-xs btn-circle h-5 w-5 min-h-0 text-error opacity-70 hover:opacity-100"
                :title="settings.locale === 'zh' ? '删除二级分类（网址将保留在主分类中）' : 'Delete subcategory (sites stay in parent)'"
                @click="removeDraftSubcategory(idx)"
              >
                <X class="h-3 w-3" />
              </button>
            </div>
          </div>
          <div v-else class="text-xs opacity-55">
            {{ settings.locale === 'zh' ? '可按主题在类内再细分子分组，支持标签筛选与折叠。' : 'Group bookmarks cleanly inside this category.' }}
          </div>
        </div>

        <div class="modal-action mt-5 flex items-center justify-between">
          <div>
            <button
              v-if="editingCategory && editingCategory.id !== 'cat-inbox'"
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
