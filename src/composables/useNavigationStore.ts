import { computed, ref, watch } from 'vue'
import {
  DEFAULT_CATEGORIES,
  DEFAULT_ITEMS,
  DEFAULT_SEARCH_ENGINES,
  DEFAULT_SETTINGS,
  faviconForUrl,
} from '../data/defaults'
import { MESSAGES } from '../i18n/messages'
import type {
  AmbientScene,
  AppSettings,
  CloudSyncConfig,
  NavCategory,
  NavItem,
  NavigationConfigExport,
  SearchEngine,
  SortMode,
  ToastNotice,
  UndoSnapshot,
  ViewMode,
} from '../types/navigation'

const STORAGE_KEYS = {
  categories: 'navi_daisy_categories_v1',
  items: 'navi_daisy_items_v1',
  engines: 'navi_daisy_engines_v1',
  settings: 'navi_daisy_settings_v1',
  cloudSync: 'navi_daisy_cloud_sync_v1',
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return structuredClone(fallback)
    return JSON.parse(raw) as T
  } catch {
    return structuredClone(fallback)
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

const categories = ref<NavCategory[]>(loadJSON(STORAGE_KEYS.categories, DEFAULT_CATEGORIES))
const items = ref<NavItem[]>(loadJSON(STORAGE_KEYS.items, DEFAULT_ITEMS))
const searchEngines = ref<SearchEngine[]>(loadJSON(STORAGE_KEYS.engines, DEFAULT_SEARCH_ENGINES))
const settings = ref<AppSettings>({
  ...DEFAULT_SETTINGS,
  ...loadJSON<Partial<AppSettings>>(STORAGE_KEYS.settings, {}),
})
const defaultSyncEndpoint =
  typeof window !== 'undefined' && window.location.protocol.startsWith('http') ? '/api/sync' : ''

const cloudSync = ref<CloudSyncConfig>({
  provider: 'rest',
  endpoint: defaultSyncEndpoint,
  username: '',
  password: '',
  token: '',
  autoSync: false,
  lastSyncedAt: null,
  ...loadJSON<Partial<CloudSyncConfig>>(STORAGE_KEYS.cloudSync, {}),
})

let isHydratingFromCloud = false
let autoSyncTimer: number | null = null

const searchQuery = ref('')
const toasts = ref<ToastNotice[]>([])
const undoStack = ref<UndoSnapshot[]>([])
const showStartupModal = ref(!settings.value.rememberStartup)

// Sync theme to <html data-theme="...">
watch(
  () => settings.value.theme,
  (theme) => {
    document.documentElement.setAttribute('data-theme', theme)
  },
  { immediate: true },
)

watch(
  () => settings.value.locale,
  (locale) => {
    document.documentElement.setAttribute('lang', locale === 'zh' ? 'zh-CN' : 'en')
  },
  { immediate: true },
)

watch(
  () => settings.value.surfaceOpacity,
  (opacity) => {
    document.documentElement.style.setProperty('--surface-opacity', `${opacity}%`)
  },
  { immediate: true },
)

function scheduleAutoPush() {
  if (!cloudSync.value.autoSync || !cloudSync.value.endpoint.trim() || isHydratingFromCloud) {
    return
  }
  if (autoSyncTimer !== null) {
    window.clearTimeout(autoSyncTimer)
  }
  autoSyncTimer = window.setTimeout(() => {
    void pushToCloudInternal(true)
  }, 1500)
}

function buildSyncHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (cloudSync.value.provider === 'webdav' && cloudSync.value.username) {
    const creds = btoa(
      unescape(encodeURIComponent(`${cloudSync.value.username}:${cloudSync.value.password}`)),
    )
    headers.Authorization = `Basic ${creds}`
  } else if (cloudSync.value.provider === 'rest' && cloudSync.value.token.trim()) {
    headers.Authorization = `Bearer ${cloudSync.value.token.trim()}`
  }
  return headers
}

async function pushToCloudInternal(silent = false): Promise<boolean> {
  const url = cloudSync.value.endpoint.trim()
  if (!url) return false
  try {
    const payload: NavigationConfigExport = {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: categories.value,
      items: items.value,
      searchEngines: searchEngines.value,
      settings: settings.value,
    }
    const res = await fetch(url, {
      method: 'PUT',
      headers: buildSyncHeaders(),
      body: JSON.stringify(payload, null, 2),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    cloudSync.value.lastSyncedAt = new Date().toISOString()
    if (!silent) pushToast(t.value.toast.syncPushed, 'success')
    return true
  } catch {
    if (!silent) pushToast(t.value.toast.syncFailed, 'error')
    return false
  }
}

async function pullFromCloudInternal(silent = false): Promise<boolean> {
  const url = cloudSync.value.endpoint.trim()
  if (!url) return false
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: buildSyncHeaders(),
    })
    if (res.status === 404 && silent) return false
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as NavigationConfigExport
    isHydratingFromCloud = true
    if (!silent) pushUndoSnapshot('pull-cloud')
    if (Array.isArray(data.categories) && data.categories.length > 0) {
      categories.value = data.categories
    }
    if (Array.isArray(data.items)) {
      items.value = data.items
    }
    if (Array.isArray(data.searchEngines) && data.searchEngines.length > 0) {
      searchEngines.value = data.searchEngines
    }
    if (data.settings) {
      settings.value = { ...settings.value, ...data.settings }
    }
    cloudSync.value.lastSyncedAt = new Date().toISOString()
    window.setTimeout(() => {
      isHydratingFromCloud = false
    }, 200)
    if (!silent) pushToast(t.value.toast.syncPulled, 'success', true)
    return true
  } catch {
    isHydratingFromCloud = false
    if (!silent) pushToast(t.value.toast.syncFailed, 'error')
    return false
  }
}

// Persist automatically + trigger debounced cloud auto-sync
watch(
  categories,
  (val) => {
    localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(val))
    scheduleAutoPush()
  },
  { deep: true },
)
watch(
  items,
  (val) => {
    localStorage.setItem(STORAGE_KEYS.items, JSON.stringify(val))
    scheduleAutoPush()
  },
  { deep: true },
)
watch(
  searchEngines,
  (val) => {
    localStorage.setItem(STORAGE_KEYS.engines, JSON.stringify(val))
    scheduleAutoPush()
  },
  { deep: true },
)
watch(
  settings,
  (val) => {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(val))
    scheduleAutoPush()
  },
  { deep: true },
)
watch(cloudSync, (val) => localStorage.setItem(STORAGE_KEYS.cloudSync, JSON.stringify(val)), {
  deep: true,
})

// Auto-pull on startup when autoSync is enabled
if (typeof window !== 'undefined' && cloudSync.value.autoSync && cloudSync.value.endpoint.trim()) {
  void pullFromCloudInternal(true)
}

const t = computed(() => MESSAGES[settings.value.locale])

function pushToast(
  message: string,
  type: ToastNotice['type'] = 'info',
  canUndo = false,
  durationMs = 4500,
) {
  const id = uid('toast')
  toasts.value.push({ id, message, type, canUndo })
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((x) => x.id !== id)
  }, durationMs)
}

function pushUndoSnapshot(label: string) {
  undoStack.value.push({
    label,
    categories: structuredClone(categories.value),
    items: structuredClone(items.value),
  })
  if (undoStack.value.length > 20) {
    undoStack.value.shift()
  }
}

function undoLastAction() {
  const snap = undoStack.value.pop()
  if (!snap) return
  categories.value = snap.categories
  items.value = snap.items
  pushToast(t.value.toast.undone, 'info', false, 2600)
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

function scoreMatch(item: NavItem, query: string): number {
  const q = query.trim().toLowerCase()
  if (!q) return 1
  const title = item.title.toLowerCase()
  const url = item.url.toLowerCase()
  const desc = item.description.toLowerCase()
  const tags = item.tags.join(' ').toLowerCase()

  let score = 0
  if (title === q) score += 100
  else if (title.startsWith(q)) score += 70
  else if (title.includes(q)) score += 50

  if (tags.includes(q)) score += 35
  if (url.includes(q)) score += 25
  if (desc.includes(q)) score += 20

  // Subsequence fuzzy match on title
  if (score === 0) {
    let qi = 0
    for (let i = 0; i < title.length && qi < q.length; i++) {
      if (title[i] === q[qi]) qi++
    }
    if (qi === q.length) score += 15
  }
  return score
}

function sortItems(list: NavItem[], mode: SortMode): NavItem[] {
  const copy = [...list]
  switch (mode) {
    case 'name':
      return copy.sort((a, b) => a.title.localeCompare(b.title))
    case 'frequency':
      return copy.sort((a, b) => b.clicks - a.clicks || a.order - b.order)
    case 'recent':
      return copy.sort(
        (a, b) => (b.lastVisitedAt ?? 0) - (a.lastVisitedAt ?? 0) || b.clicks - a.clicks,
      )
    case 'manual':
    default:
      return copy.sort((a, b) => a.order - b.order)
  }
}

export function useNavigationStore() {
  const surfaceClass = computed(() => {
    switch (settings.value.surfaceStyle) {
      case 'solid':
        return 'surface-solid'
      case 'minimal':
        return 'surface-minimal'
      case 'neon':
        return 'surface-neon'
      case 'glass':
      default:
        return 'surface-glass'
    }
  })

  const sortedCategories = computed(() =>
    [...categories.value].sort((a, b) => a.order - b.order),
  )

  const enabledSearchEngines = computed(() =>
    searchEngines.value.filter((e) => e.enabled).slice(0, 5),
  )

  const matchingItems = computed(() => {
    const q = searchQuery.value.trim()
    if (!q) return []
    return items.value
      .map((item) => ({ item, score: scoreMatch(item, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || b.item.clicks - a.item.clicks)
      .map((entry) => entry.item)
  })

  const pinnedItems = computed(() =>
    sortItems(
      items.value.filter((item) => item.pinned),
      settings.value.sortMode,
    ),
  )

  const recentItems = computed(() =>
    [...items.value]
      .filter((item) => item.lastVisitedAt !== null)
      .sort((a, b) => (b.lastVisitedAt ?? 0) - (a.lastVisitedAt ?? 0))
      .slice(0, 6),
  )

  const frequentItems = computed(() =>
    [...items.value]
      .filter((item) => item.clicks > 0)
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 6),
  )

  function itemsForCategory(categoryId: string): NavItem[] {
    const q = searchQuery.value.trim()
    let list = items.value.filter((item) => item.categoryId === categoryId)
    if (q) {
      list = list.filter((item) => scoreMatch(item, q) > 0)
    }
    return sortItems(list, settings.value.sortMode)
  }

  function recordVisit(item: NavItem) {
    const target = items.value.find((x) => x.id === item.id)
    if (target) {
      target.clicks += 1
      target.lastVisitedAt = Date.now()
    }
    window.open(item.url, '_blank', 'noopener,noreferrer')
  }

  function addItem(payload: {
    categoryId: string
    title: string
    url: string
    description: string
    icon: string
    tags: string[]
    pinned: boolean
  }) {
    const url = normalizeUrl(payload.url)
    const categoryItems = items.value.filter((i) => i.categoryId === payload.categoryId)
    const newItem: NavItem = {
      id: uid('site'),
      categoryId: payload.categoryId,
      title: payload.title.trim() || new URL(url).hostname,
      url,
      description: payload.description.trim(),
      icon: payload.icon.trim() || faviconForUrl(url),
      tags: payload.tags.filter(Boolean),
      pinned: payload.pinned,
      clicks: 0,
      lastVisitedAt: null,
      order: categoryItems.length,
    }
    items.value.push(newItem)
    pushToast(`${t.value.toast.added}: ${newItem.title}`, 'success')
  }

  function updateItem(id: string, patch: Partial<Omit<NavItem, 'id'>>) {
    const target = items.value.find((i) => i.id === id)
    if (!target) return
    pushUndoSnapshot(`edit:${target.title}`)
    if (patch.url) {
      patch.url = normalizeUrl(patch.url)
      if (!patch.icon) {
        patch.icon = faviconForUrl(patch.url)
      }
    }
    Object.assign(target, patch)
    pushToast(`${t.value.toast.updated}: ${target.title}`, 'success', true)
  }

  function deleteItem(id: string) {
    const target = items.value.find((i) => i.id === id)
    if (!target) return
    pushUndoSnapshot(`delete:${target.title}`)
    items.value = items.value.filter((i) => i.id !== id)
    pushToast(`${t.value.toast.deleted}: ${target.title}`, 'warning', true)
  }

  function togglePin(id: string) {
    const target = items.value.find((i) => i.id === id)
    if (!target) return
    target.pinned = !target.pinned
  }

  function reorderItem(sourceId: string, targetId: string) {
    if (settings.value.sortMode !== 'manual' || sourceId === targetId) return
    const source = items.value.find((i) => i.id === sourceId)
    const target = items.value.find((i) => i.id === targetId)
    if (!source || !target) return

    source.categoryId = target.categoryId
    const siblings = items.value
      .filter((i) => i.categoryId === target.categoryId && i.id !== source.id)
      .sort((a, b) => a.order - b.order)
    const targetIdx = siblings.findIndex((i) => i.id === target.id)
    siblings.splice(targetIdx < 0 ? siblings.length : targetIdx, 0, source)
    siblings.forEach((item, idx) => {
      item.order = idx
    })
  }

  function addCategory(name: string, icon: string) {
    const cat: NavCategory = {
      id: uid('cat'),
      name: name.trim(),
      icon: icon.trim() || '📁',
      collapsed: false,
      order: categories.value.length,
    }
    categories.value.push(cat)
    pushToast(`${t.value.addCategory}: ${cat.name}`, 'success')
    return cat
  }

  function updateCategory(id: string, name: string, icon: string) {
    const target = categories.value.find((c) => c.id === id)
    if (!target) return
    pushUndoSnapshot(`edit-cat:${target.name}`)
    target.name = name.trim()
    target.icon = icon.trim() || '📁'
    pushToast(`${t.value.editCategory}: ${target.name}`, 'success', true)
  }

  function deleteCategory(id: string) {
    const target = categories.value.find((c) => c.id === id)
    if (!target) return
    pushUndoSnapshot(`delete-cat:${target.name}`)
    categories.value = categories.value.filter((c) => c.id !== id)
    items.value = items.value.filter((i) => i.categoryId !== id)
    pushToast(`${t.value.toast.deleted}: ${target.name}`, 'warning', true)
  }

  function toggleCategoryCollapse(id: string) {
    const target = categories.value.find((c) => c.id === id)
    if (target) target.collapsed = !target.collapsed
  }

  function setAllCategoriesCollapsed(collapsed: boolean) {
    categories.value.forEach((c) => {
      c.collapsed = collapsed
    })
  }

  function batchAddItems(
    categoryId: string,
    parsed: Array<{ title: string; url: string; description: string; icon?: string }>,
    options: { includeDesc: boolean; includeIcon: boolean },
  ) {
    if (parsed.length === 0) return
    pushUndoSnapshot('batch-add')
    let orderStart = items.value.filter((i) => i.categoryId === categoryId).length
    for (const entry of parsed) {
      const url = normalizeUrl(entry.url)
      if (!url) continue
      items.value.push({
        id: uid('site'),
        categoryId,
        title: entry.title.trim() || url,
        url,
        description: options.includeDesc ? entry.description.trim() : '',
        icon: options.includeIcon ? entry.icon?.trim() || faviconForUrl(url) : '',
        tags: [],
        pinned: false,
        clicks: 0,
        lastVisitedAt: null,
        order: orderStart++,
      })
    }
    pushToast(`${t.value.toast.batchAdded} (${parsed.length})`, 'success', true)
  }

  async function pushToCloud(): Promise<boolean> {
    return pushToCloudInternal(false)
  }

  async function pullFromCloud(): Promise<boolean> {
    return pullFromCloudInternal(false)
  }

  function exportConfig(): NavigationConfigExport {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: categories.value,
      items: items.value,
      searchEngines: searchEngines.value,
      settings: settings.value,
    }
  }

  function importConfig(data: NavigationConfigExport) {
    pushUndoSnapshot('import-json')
    if (Array.isArray(data.categories) && data.categories.length > 0) {
      categories.value = data.categories
    }
    if (Array.isArray(data.items)) {
      items.value = data.items
    }
    if (Array.isArray(data.searchEngines) && data.searchEngines.length > 0) {
      searchEngines.value = data.searchEngines
    }
    if (data.settings) {
      settings.value = { ...settings.value, ...data.settings }
    }
    pushToast(t.value.toast.imported, 'success', true)
  }

  function toggleSearchEngine(id: string) {
    const target = searchEngines.value.find((e) => e.id === id)
    if (!target) return
    if (!target.enabled && enabledSearchEngines.value.length >= 5) {
      pushToast(t.value.toast.maxEngines, 'warning')
      return
    }
    target.enabled = !target.enabled
  }

  function addSearchEngine(name: string, urlTemplate: string) {
    if (!name.trim() || !urlTemplate.includes('{q}')) return
    const canEnable = enabledSearchEngines.value.length < 5
    searchEngines.value.push({
      id: uid('eng'),
      name: name.trim(),
      urlTemplate: urlTemplate.trim(),
      shortcut: name.trim().slice(0, 2).toLowerCase(),
      enabled: canEnable,
    })
  }

  function removeSearchEngine(id: string) {
    searchEngines.value = searchEngines.value.filter((e) => e.id !== id)
  }

  function setViewMode(mode: ViewMode) {
    settings.value.viewMode = mode
  }

  function setSortMode(mode: SortMode) {
    settings.value.sortMode = mode
  }

  function setAmbientScene(scene: AmbientScene) {
    settings.value.ambientScene = scene
  }

  function resetToDefaults() {
    pushUndoSnapshot('reset')
    categories.value = structuredClone(DEFAULT_CATEGORIES)
    items.value = structuredClone(DEFAULT_ITEMS)
    searchEngines.value = structuredClone(DEFAULT_SEARCH_ENGINES)
    settings.value = structuredClone(DEFAULT_SETTINGS)
    pushToast(t.value.toast.resetDone, 'info', true)
  }

  return {
    categories,
    sortedCategories,
    items,
    searchEngines,
    enabledSearchEngines,
    settings,
    surfaceClass,
    cloudSync,
    searchQuery,
    toasts,
    undoStack,
    showStartupModal,
    t,
    matchingItems,
    pinnedItems,
    recentItems,
    frequentItems,
    itemsForCategory,
    recordVisit,
    addItem,
    updateItem,
    deleteItem,
    togglePin,
    reorderItem,
    addCategory,
    updateCategory,
    deleteCategory,
    toggleCategoryCollapse,
    setAllCategoriesCollapsed,
    batchAddItems,
    exportConfig,
    importConfig,
    pushToCloud,
    pullFromCloud,
    toggleSearchEngine,
    addSearchEngine,
    removeSearchEngine,
    setViewMode,
    setSortMode,
    setAmbientScene,
    undoLastAction,
    pushToast,
    resetToDefaults,
  }
}
