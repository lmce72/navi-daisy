<script setup lang="ts">
import { ChevronDown, Contrast, FolderTree, Globe, Loader2, Pin, Plus, RotateCcw, Sparkles, Tag, Wand2, X } from 'lucide-vue-next'
import { computed, reactive, ref, watch } from 'vue'
import { useNavigationStore } from '../composables/useNavigationStore'
import { faviconForUrl } from '../data/defaults'
import type { NavItem } from '../types/navigation'
import {
  type IconBlendMode,
  buildStyledIcon,
  contrastBwForHex,
  parseIconSpec,
} from '../utils/iconStyle'
import AppIcon from './AppIcon.vue'
import IconPicker from './IconPicker.vue'
import SiteIcon from './SiteIcon.vue'

export interface SiteDraftPreset {
  title?: string
  url?: string
  pinned?: boolean
  categoryId?: string
  subcategoryId?: string
}

const props = defineProps<{
  open: boolean
  editingItem: NavItem | null
  defaultCategoryId?: string
  initialDraft?: SiteDraftPreset | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const {
  sortedCategories,
  activeProfile,
  effectivePrimaryHex,
  settings,
  allTags,
  resolvedDefaultCategoryId,
  setDefaultCategory,
  t,
  addItem,
  updateItem,
  deleteItem,
  addSubcategory,
  aiParseSiteDraft,
} = useNavigationStore()

const categoryMenuOpen = ref(false)
const quickSubName = ref('')
const selectedCategory = computed(
  () => sortedCategories.value.find((c) => c.id === form.categoryId) ?? sortedCategories.value[0],
)
const availableSubcategories = computed(() => selectedCategory.value?.subcategories || [])

function quickCreateSubcategory() {
  const catId = form.categoryId
  const name = quickSubName.value.trim()
  if (!catId || !name) return
  const created = addSubcategory(catId, name)
  if (created) {
    form.subcategoryId = created.id
  }
  quickSubName.value = ''
}

const showIconPicker = ref(false)
const iconColor = ref<string>('')
const iconBg = ref<string>('')
const iconBlend = ref<IconBlendMode>('')
const iconInvert = ref(false)
const aiQuickInput = ref('')
const aiParsing = ref(false)
const fetchingMeta = ref(false)
const tagInput = ref('')

async function autoFillNameFromUrl() {
  const raw = form.url.trim()
  if (!raw) return
  fetchingMeta.value = true
  try {
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    const isHttp = typeof window !== 'undefined' && window.location.protocol.startsWith('http')
    const base = isHttp ? '/api/meta' : 'https://navi-daisy.rss-cf-proxy.workers.dev/api/meta'
    const res = await fetch(`${base}?url=${encodeURIComponent(normalized)}`)
    if (res.ok) {
      const data = (await res.json()) as { title?: string; description?: string }
      if (data.title?.trim()) {
        form.title = data.title.trim()
      }
      if (!form.description.trim() && data.description?.trim()) {
        form.description = data.description.trim()
      }
      return
    }
  } catch {
    // fallback to hostname below
  } finally {
    fetchingMeta.value = false
  }
  try {
    const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    const host = parsed.hostname.replace(/^www\./, '').split('.')[0] || parsed.hostname
    form.title = host.charAt(0).toUpperCase() + host.slice(1)
  } catch {
    // ignore invalid url
  }
}

function addTagValue(raw: string) {
  const parts = raw
    .split(/[,，\s]+/)
    .map((s) => s.trim().replace(/^#/, ''))
    .filter(Boolean)
  for (const p of parts) {
    if (!form.tags.includes(p)) form.tags.push(p)
  }
  tagInput.value = ''
}

function removeTag(tag: string) {
  form.tags = form.tags.filter((x) => x !== tag)
}

function toggleSuggestedTag(tag: string) {
  if (form.tags.includes(tag)) removeTag(tag)
  else form.tags.push(tag)
}

async function handleAiQuickFill() {
  if (!aiQuickInput.value.trim()) return
  aiParsing.value = true
  const draft = await aiParseSiteDraft(aiQuickInput.value)
  aiParsing.value = false
  if (!draft) return
  if (draft.title) form.title = draft.title
  if (draft.url) form.url = draft.url
  if (draft.description) form.description = draft.description
  if (draft.categoryId) form.categoryId = draft.categoryId
  if (draft.tags.length > 0) {
    for (const tg of draft.tags) {
      if (!form.tags.includes(tg)) form.tags.push(tg)
    }
  }
}

function applyColorToIcon(hex: string) {
  iconColor.value = hex
  const baseIcon = form.icon.trim() || previewIcon.value
  if (!baseIcon) return
  form.icon = buildStyledIcon(baseIcon, { bg: iconBg.value, fg: hex })
}

function applyBgToIcon(hex: string) {
  iconBg.value = hex
  const baseIcon = form.icon.trim() || previewIcon.value
  if (!baseIcon) return
  form.icon = buildStyledIcon(baseIcon, { bg: hex, fg: iconColor.value })
}

function clearIconBg() {
  iconBg.value = ''
  if (!form.icon.trim()) return
  form.icon = buildStyledIcon(form.icon, {
    bg: '',
    fg: iconColor.value,
    blend: iconBlend.value,
    invert: iconInvert.value,
  })
}

function resetIconColors() {
  iconBg.value = ''
  iconColor.value = ''
  iconBlend.value = ''
  iconInvert.value = false
  if (!form.icon.trim()) return
  form.icon = buildStyledIcon(form.icon, {
    bg: '',
    fg: '',
    blend: '',
    invert: false,
  })
}

function autoContrastBw() {
  const targetBg = iconBg.value || activeProfile.value.accentColor || '#1e293b'
  const bw = contrastBwForHex(targetBg)
  applyColorToIcon(bw)
}

function toggleIconBlend(mode: 'multiply' | 'screen') {
  iconBlend.value = iconBlend.value === mode ? '' : mode
  const baseIcon = form.icon.trim() || previewIcon.value
  if (!baseIcon) return
  form.icon = buildStyledIcon(baseIcon, {
    bg: iconBg.value,
    fg: iconColor.value,
    blend: iconBlend.value,
    invert: iconInvert.value,
  })
}

function toggleIconInvert() {
  iconInvert.value = !iconInvert.value
  const baseIcon = form.icon.trim() || previewIcon.value
  if (!baseIcon) return
  form.icon = buildStyledIcon(baseIcon, {
    bg: iconBg.value,
    fg: iconColor.value,
    blend: iconBlend.value,
    invert: iconInvert.value,
  })
}

function selectPickedIcon(url: string) {
  const parsed = parseIconSpec(url)
  const fgToUse = parsed.fg || iconColor.value
  form.icon = buildStyledIcon(parsed.base || url, {
    bg: iconBg.value,
    fg: fgToUse,
    blend: iconBlend.value,
    invert: iconInvert.value,
  })
  iconColor.value = fgToUse
}

const form = reactive({
  title: '',
  url: '',
  categoryId: '',
  subcategoryId: '',
  description: '',
  icon: '',
  tags: [] as string[],
  pinned: false,
})

watch(
  () => form.categoryId,
  (nextCatId) => {
    if (!form.subcategoryId) return
    const cat = sortedCategories.value.find((c) => c.id === nextCatId)
    if (!(cat?.subcategories || []).some((s) => s.id === form.subcategoryId)) {
      form.subcategoryId = ''
    }
  },
)

watch(
  () => [props.open, props.editingItem, props.defaultCategoryId, props.initialDraft] as const,
  ([isOpen, item, defaultCat, draft]) => {
    if (!isOpen) return
    tagInput.value = ''
    quickSubName.value = ''
    categoryMenuOpen.value = false
    if (item) {
      form.title = item.title
      form.url = item.url
      form.categoryId = item.categoryId
      form.subcategoryId = item.subcategoryId || ''
      form.description = item.description
      form.icon = item.icon
      form.tags = [...(item.tags || [])]
      form.pinned = item.pinned
      const parsed = parseIconSpec(item.icon)
      iconBg.value = parsed.bg
      iconColor.value = parsed.fg
      iconBlend.value = parsed.blend
      iconInvert.value = parsed.invert
    } else {
      form.title = draft?.title || ''
      form.url = draft?.url || ''
      form.categoryId =
        draft?.categoryId ||
        defaultCat ||
        resolvedDefaultCategoryId.value ||
        sortedCategories.value[0]?.id ||
        ''
      form.subcategoryId = draft?.subcategoryId || ''
      form.description = ''
      form.icon = ''
      form.tags = []
      form.pinned = Boolean(draft?.pinned)
      iconBg.value = ''
      iconColor.value = ''
      iconBlend.value = ''
      iconInvert.value = false
    }
    showIconPicker.value = false
  },
  { immediate: true },
)

const previewIcon = computed(() => {
  if (form.icon.trim()) return form.icon.trim()
  if (form.url.trim()) {
    const normalized = /^https?:\/\//i.test(form.url.trim())
      ? form.url.trim()
      : `https://${form.url.trim()}`
    return faviconForUrl(normalized)
  }
  return ''
})

function submit() {
  if (!form.url.trim() || !form.categoryId) return
  if (tagInput.value.trim()) {
    addTagValue(tagInput.value)
  }
  const tags = [...form.tags]

  if (props.editingItem) {
    updateItem(props.editingItem.id, {
      title: form.title.trim() || form.url.trim(),
      url: form.url.trim(),
      categoryId: form.categoryId,
      subcategoryId: form.subcategoryId || undefined,
      description: form.description.trim(),
      icon: form.icon.trim(),
      tags,
      pinned: form.pinned,
    })
  } else {
    addItem({
      title: form.title.trim(),
      url: form.url.trim(),
      categoryId: form.categoryId,
      subcategoryId: form.subcategoryId || undefined,
      description: form.description.trim(),
      icon: form.icon.trim(),
      tags,
      pinned: form.pinned,
    })
  }
  emit('close')
}

function remove() {
  if (!props.editingItem) return
  deleteItem(props.editingItem.id)
  emit('close')
}
</script>

<template>
  <dialog class="modal" :class="{ 'modal-open': open }">
    <div class="modal-box max-w-lg rounded-2xl border border-base-content/15 bg-base-100/95 shadow-2xl backdrop-blur-xl">
      <div class="mb-4 flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <div
            class="flex h-9 w-9 items-center justify-center rounded-full border border-base-content/10"
            :class="iconBg ? '' : 'bg-base-200'"
            :style="iconBg ? { backgroundColor: iconBg } : undefined"
          >
            <SiteIcon
              v-if="previewIcon"
              :icon="previewIcon"
              :url="form.url"
              img-class="h-5 w-5 rounded object-contain"
              tone="solid"
            />
            <Globe v-else class="h-4 w-4 opacity-60" />
          </div>
          <h3 class="text-lg font-bold">
            {{ editingItem ? t.editSite : t.addSite }}
          </h3>
        </div>
        <button type="button" class="btn btn-ghost btn-sm btn-circle" @click="emit('close')">
          <X class="h-4 w-4" />
        </button>
      </div>

      <form class="space-y-4" @submit.prevent="submit">
        <!-- AI Agent Quick Add Bar (when creating a new site) -->
        <div
          v-if="!editingItem"
          class="rounded-xl border border-primary/25 bg-primary/5 p-2.5 space-y-1.5"
        >
          <div class="join w-full">
            <input
              v-model="aiQuickInput"
              type="text"
              class="input input-bordered input-xs join-item flex-1 bg-base-100"
              :placeholder="
                settings.locale === 'zh'
                  ? 'Agent 快速添加：粘贴链接或一句话描述，自动识别标题、简介与分类…'
                  : 'Agent Quick Add: paste URL or describe a site to auto-fill…'
              "
              @keydown.enter.prevent="handleAiQuickFill"
            />
            <button
              type="button"
              class="btn btn-primary btn-xs join-item gap-1"
              :disabled="aiParsing || !aiQuickInput.trim()"
              @click="handleAiQuickFill"
            >
              <Loader2 v-if="aiParsing" class="h-3 w-3 animate-spin" />
              <Sparkles v-else class="h-3 w-3" />
              <span>{{ settings.locale === 'zh' ? 'AI 识别' : 'AI Fill' }}</span>
            </button>
          </div>
        </div>

        <!-- 1. Website URL First + Auto-Fill Name Button -->
        <div class="flex w-full items-stretch gap-2">
          <label class="floating-label mui-field min-w-0 flex-1">
            <span>{{ t.form.url }}</span>
            <input
              v-model="form.url"
              type="text"
              class="input input-bordered w-full"
              placeholder="https://example.com"
              required
            />
          </label>
          <button
            type="button"
            class="btn btn-primary btn-soft h-auto min-h-0 shrink-0 gap-1.5 self-stretch rounded-field border border-base-content/15 px-3"
            :disabled="fetchingMeta || !form.url.trim()"
            :title="settings.locale === 'zh' ? '根据网址自动获取网站名称' : 'Auto-fill site name from URL'"
            @click="autoFillNameFromUrl"
          >
            <Loader2 v-if="fetchingMeta" class="h-4 w-4 animate-spin" />
            <Wand2 v-else class="h-4 w-4" />
            <span class="text-xs whitespace-nowrap">
              {{ settings.locale === 'zh' ? '自动填名' : 'Auto Name' }}
            </span>
          </button>
        </div>

        <!-- 2. Site Title + Category -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <!-- MUI-inspired DaisyUI floating-label -->
          <label class="floating-label mui-field">
            <span>{{ t.form.title }}</span>
            <input
              v-model="form.title"
              type="text"
              class="input input-bordered w-full"
              :placeholder="t.form.title"
              required
            />
          </label>

          <!-- Category Dropdown with 1-Click Pin Default Button -->
          <div class="relative">
            <span class="pointer-events-none absolute -top-2 left-3 z-10 bg-base-100 px-1 text-xs opacity-70">
              {{ t.form.category }}
            </span>
            <button
              type="button"
              class="input input-bordered flex w-full cursor-pointer items-center justify-between gap-2 text-left text-sm"
              @click="categoryMenuOpen = !categoryMenuOpen"
            >
              <span class="flex min-w-0 items-center gap-2">
                <AppIcon
                  v-if="selectedCategory"
                  :name="selectedCategory.icon"
                  size-class="h-4 w-4 shrink-0 text-primary"
                />
                <span class="truncate">{{ selectedCategory?.name || 'Inbox' }}</span>
                <span
                  v-if="selectedCategory && selectedCategory.id === resolvedDefaultCategoryId"
                  class="badge badge-primary badge-soft badge-xs shrink-0"
                >
                  {{ settings.locale === 'zh' ? '默认' : 'Default' }}
                </span>
              </span>
              <ChevronDown
                class="h-4 w-4 shrink-0 opacity-60 transition-transform"
                :class="{ 'rotate-180': categoryMenuOpen }"
              />
            </button>

            <div
              v-if="categoryMenuOpen"
              class="fixed inset-0 z-30"
              @click="categoryMenuOpen = false"
            />

            <div
              v-if="categoryMenuOpen"
              class="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-base-content/15 bg-base-100 p-1.5 shadow-2xl space-y-0.5"
            >
              <div
                v-for="cat in sortedCategories"
                :key="cat.id"
                class="flex items-center justify-between gap-1 rounded-xl px-2 py-1.5 text-sm transition-colors hover:bg-base-200/80"
                :class="{ 'bg-primary/12 text-primary font-medium': form.categoryId === cat.id }"
              >
                <button
                  type="button"
                  class="flex min-w-0 flex-1 items-center gap-2 text-left"
                  @click="form.categoryId = cat.id; categoryMenuOpen = false"
                >
                  <AppIcon :name="cat.icon" size-class="h-4 w-4 shrink-0 text-primary" />
                  <span class="truncate">{{ cat.name }}</span>
                  <span
                    v-if="cat.id === resolvedDefaultCategoryId"
                    class="badge badge-primary badge-soft badge-xs shrink-0"
                  >
                    {{ settings.locale === 'zh' ? '默认' : 'Default' }}
                  </span>
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs btn-circle h-6 w-6 min-h-0 shrink-0"
                  :class="
                    cat.id === resolvedDefaultCategoryId
                      ? 'bg-primary/15 text-primary'
                      : 'opacity-55 hover:opacity-100 hover:text-primary'
                  "
                  :title="
                    cat.id === resolvedDefaultCategoryId
                      ? settings.locale === 'zh'
                        ? '当前默认分类'
                        : 'Current default category'
                      : settings.locale === 'zh'
                        ? '设为默认分类'
                        : 'Pin as default category'
                  "
                  @click.stop="setDefaultCategory(cat.id); form.categoryId = cat.id"
                >
                  <Pin class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Secondary Subcategory Selector + Quick Inline Add -->
        <div class="space-y-1.5 rounded-xl border border-base-content/12 bg-base-200/35 px-3 py-2 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 font-medium opacity-80">
              <FolderTree class="h-3.5 w-3.5 text-primary" />
              {{ settings.locale === 'zh' ? '二级分类（可选）' : 'Subcategory (Optional)' }}
            </span>
            <div class="join">
              <input
                v-model="quickSubName"
                type="text"
                class="input input-bordered input-xs join-item w-32"
                :placeholder="settings.locale === 'zh' ? '新建子分类…' : 'New sub…'"
                @keydown.enter.prevent="quickCreateSubcategory"
              />
              <button
                type="button"
                class="btn btn-ghost btn-xs join-item bg-base-100/80 hover:btn-primary"
                :disabled="!quickSubName.trim()"
                @click="quickCreateSubcategory"
              >
                <Plus class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button
              type="button"
              class="btn btn-xs h-6 min-h-0 rounded-full px-2.5 font-normal"
              :class="!form.subcategoryId ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
              @click="form.subcategoryId = ''"
            >
              {{ settings.locale === 'zh' ? '默认（不分组）' : 'None' }}
            </button>
            <button
              v-for="sub in availableSubcategories"
              :key="sub.id"
              type="button"
              class="btn btn-xs h-6 min-h-0 rounded-full px-2.5 font-normal"
              :class="form.subcategoryId === sub.id ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
              @click="form.subcategoryId = sub.id"
            >
              {{ sub.name }}
            </button>
          </div>
        </div>

        <label class="floating-label mui-field block">
          <span>{{ t.form.description }}</span>
          <input
            v-model="form.description"
            type="text"
            class="input input-bordered w-full"
            :placeholder="t.form.description"
          />
        </label>

        <!-- Visual Icon Preview + Background Color + Icon Color + Auto B/W -->
        <div class="space-y-2 rounded-xl border border-base-content/15 bg-base-200/45 px-3 py-2.5">
            <button
              type="button"
              class="flex w-full items-center gap-2.5 text-left"
              @click="showIconPicker = !showIconPicker"
            >
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-base-content/10 shadow-xs"
                :class="iconBg ? '' : 'bg-base-100'"
                :style="iconBg ? { backgroundColor: iconBg } : undefined"
              >
                <SiteIcon
                  :icon="previewIcon"
                  :url="form.url"
                  img-class="h-5 w-5 rounded object-contain"
                  tone="solid"
                />
              </span>
              <span class="flex items-center gap-1 text-xs font-medium text-primary truncate">
                <Sparkles class="h-3.5 w-3.5 shrink-0" />
                <span>{{ showIconPicker ? t.iconPicker.close : t.iconPicker.open }}</span>
              </span>
            </button>

            <div class="flex flex-wrap items-center justify-between gap-1.5 border-t border-base-content/10 pt-2 text-xs">
              <div class="flex items-center gap-1">
                <span class="opacity-70">{{ settings.locale === 'zh' ? '背景' : 'Bg' }}</span>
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
                  @click="clearIconBg"
                >
                  <X class="h-3 w-3" />
                </button>
              </div>
              <div class="flex items-center gap-1">
                <span class="opacity-70">{{ settings.locale === 'zh' ? '图标' : 'Icon' }}</span>
                <input
                  :value="iconColor || effectivePrimaryHex || activeProfile.accentColor || '#4c78dd'"
                  type="color"
                  class="color-circle h-5 w-5 shrink-0 border border-base-content/25"
                  :title="t.iconPicker.iconColor"
                  @input="applyColorToIcon(($event.target as HTMLInputElement).value)"
                />
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-6 min-h-0 gap-1 rounded-full border border-base-content/15 px-1.5 text-xs"
                  :title="settings.locale === 'zh' ? '根据背景色自动设黑/白色' : 'Auto black/white'"
                  @click="autoContrastBw"
                >
                  <Contrast class="h-3 w-3" />
                  <span>{{ settings.locale === 'zh' ? '黑白' : 'B/W' }}</span>
                </button>
                <button
                  type="button"
                  class="btn btn-ghost btn-xs h-6 min-h-0 gap-1 rounded-full border border-base-content/15 px-1.5 text-xs"
                  :class="{ 'opacity-45': !iconBg && !iconColor && !iconBlend && !iconInvert }"
                  :title="settings.locale === 'zh' ? '恢复默认（跟随强调色）' : 'Reset to default (follow accent)'"
                  @click="resetIconColors"
                >
                  <RotateCcw class="h-3 w-3" />
                  <span>{{ settings.locale === 'zh' ? '恢复默认' : 'Reset' }}</span>
                </button>
              </div>
            </div>

            <!-- Per-Icon Favicon Background Removal (Remove White / Remove Black / Invert) -->
            <div class="flex flex-wrap items-center gap-1.5 border-t border-base-content/10 pt-2 text-xs">
              <button
                type="button"
                class="btn btn-xs h-6 min-h-0 rounded-full px-2.5 text-xs"
                :class="iconBlend === 'multiply' ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="toggleIconBlend('multiply')"
              >
                {{ settings.locale === 'zh' ? '去白底' : 'No White Bg' }}
              </button>
              <button
                type="button"
                class="btn btn-xs h-6 min-h-0 rounded-full px-2.5 text-xs"
                :class="iconBlend === 'screen' ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="toggleIconBlend('screen')"
              >
                {{ settings.locale === 'zh' ? '去黑底' : 'No Black Bg' }}
              </button>
              <button
                type="button"
                class="btn btn-xs h-6 min-h-0 rounded-full px-2.5 text-xs"
                :class="iconInvert ? 'btn-primary' : 'btn-ghost bg-base-100/70'"
                @click="toggleIconInvert"
              >
                {{ settings.locale === 'zh' ? '深色反白' : 'Invert' }}
              </button>
            </div>
        </div>

        <!-- Unified Tag Area: Selected Tags + Existing Tags + Inline Input on the Right -->
        <div class="space-y-2 rounded-xl border border-base-content/15 bg-base-200/45 p-2.5">
          <div v-if="form.tags.length > 0" class="flex flex-wrap items-center gap-1.5">
            <span
              v-for="tg in form.tags"
              :key="tg"
              class="badge badge-primary h-7 gap-1.5 px-2.5 text-xs font-medium"
            >
              <span>#{{ tg }}</span>
              <button
                type="button"
                class="hover:opacity-75"
                @click="removeTag(tg)"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span class="mr-0.5 inline-flex items-center text-xs opacity-65">
              <Tag class="h-4 w-4" />
            </span>
            <button
              v-for="entry in allTags.slice(0, 12)"
              :key="entry.tag"
              type="button"
              class="btn btn-xs h-7 min-h-0 rounded-full px-2.5 text-xs font-medium"
              :class="form.tags.includes(entry.tag) ? 'btn-primary' : 'btn-ghost bg-base-100/75'"
              @click="toggleSuggestedTag(entry.tag)"
            >
              #{{ entry.tag }}
            </button>
            <div class="join min-w-36 flex-1">
              <input
                v-model="tagInput"
                type="text"
                class="input input-bordered input-xs h-7 min-h-0 join-item w-full text-xs"
                :placeholder="settings.locale === 'zh' ? '输入标签回车添加…' : 'Add tag + Enter…'"
                @keydown.enter.prevent="addTagValue(tagInput)"
                @keydown.,.prevent="addTagValue(tagInput)"
              />
              <button
                type="button"
                class="btn btn-xs h-7 min-h-0 btn-ghost border border-base-content/15 join-item px-2"
                @click="addTagValue(tagInput)"
              >
                <Plus class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <IconPicker
          v-if="showIconPicker"
          :site-url="form.url"
          :initial-query="form.title"
          :initial-description="form.description"
          :tint-color="iconColor"
          @update:tint-color="applyColorToIcon($event)"
          @select="selectPickedIcon($event)"
          @close="showIconPicker = false"
        />

        <label class="flex cursor-pointer items-center gap-3 rounded-xl bg-base-200/60 px-3 py-2.5">
          <input v-model="form.pinned" type="checkbox" class="toggle toggle-primary toggle-sm" />
          <span class="text-sm">{{ t.form.pinned }}</span>
        </label>

        <div class="modal-action mt-5 flex items-center justify-between">
          <div>
            <button
              v-if="editingItem"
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
