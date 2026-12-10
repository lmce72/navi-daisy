export type CategoryViewMode = 'icon' | 'tile' | 'list'
export type ViewMode = 'tile' | 'icon' | 'list'
export type LegacyViewMode = ViewMode | 'category'
export type SortMode = 'manual' | 'name' | 'frequency' | 'recent'
export type DiyBgMode = 'default' | 'solid' | 'linear' | 'radial' | 'transparent'
export type DiyBorderStyle = 'default' | 'solid' | 'dashed' | 'dotted' | 'none'
export type DiyShadowPreset = 'default' | 'none' | 'soft' | 'elevated' | 'glow'
export type DiyHoverEffect = 'default' | 'none' | 'lift' | 'scale' | 'glow'

export interface DiyStyleConfig {
  bgMode?: DiyBgMode
  bgColor1?: string
  bgColor2?: string
  bgColor3?: string
  bgAngle?: number
  bgOpacity?: number
  backdropBlur?: number
  backdropSaturate?: number
  backdropBrightness?: number
  borderStyle?: DiyBorderStyle
  borderColor?: string
  borderOpacity?: number
  borderWidth?: number
  borderRadius?: number
  shadowPreset?: DiyShadowPreset
  glowColor?: string
  glowIntensity?: number
  textColor?: string
  accentColor?: string
  paddingScale?: number
  hoverEffect?: DiyHoverEffect
  customCss?: string
}
export type ColorMode = 'system' | 'light' | 'dark'
export type BgType = 'none' | 'mesh' | 'color' | 'image'
export type BgMeshPreset = 'aurora' | 'midnight' | 'sunset' | 'ocean' | 'forest'
export type SurfaceStyle = 'glass' | 'solid' | 'minimal' | 'neon'
export type StartupMode = 'full' | 'search' | 'ambient'
export type MobileListMode = 'compact' | 'scroll'
export type IconBoxStyle = 'card' | 'frameless' | 'light-pad'
export type Locale = 'zh' | 'en'

export interface AtmosphereProfile {
  id: string
  name: string
  icon: string
  colorMode: ColorMode
  accentColor: string
  bgType: BgType
  bgMeshPreset: BgMeshPreset
  bgColor: string
  bgColor2: string
  bgImage: string
  bgBlur: number
  bgDim: number
  surfaceStyle: SurfaceStyle
  surfaceOpacity: number
  isBuiltin?: boolean
}

export interface NavSubcategory {
  id: string
  name: string
  icon?: string
  order: number
  collapsed?: boolean
}

export interface NavItem {
  id: string
  categoryId: string
  subcategoryId?: string
  title: string
  url: string
  description: string
  icon: string
  tags: string[]
  pinned: boolean
  clicks: number
  lastVisitedAt: number | null
  order: number
}

export interface NavCategory {
  id: string
  name: string
  icon: string
  collapsed: boolean
  order: number
  isSystem?: boolean
  subcategories?: NavSubcategory[]
}

export interface SearchEngine {
  id: string
  name: string
  urlTemplate: string
  shortcut: string
  enabled: boolean
  isAI?: boolean
}

export interface HistoryDomainEntry {
  domain: string
  title: string
  url: string
  icon: string
  visits: number
  lastVisitedAt: number
}

export interface CloudFontMeta {
  id: string
  name: string
  target: 'latin' | 'cjk'
  mime: string
  url: string
  size: number
  uploadedAt: string
}

export interface BoardDoc {
  id: string
  title: string
  icon: string
  markdown: string
  updatedAt?: number
}

export interface ClockTimezoneItem {
  id: string
  label: string
  timeZone: string // 'local' or IANA e.g. 'Asia/Tokyo'
}

export type ClockStackModule = 'stopwatch' | 'countdown' | 'weather'

export interface FontSettings {
  latinFamily: string
  latinUrl: string
  cjkFamily: string
  cjkUrl: string
}

export type BrowserShortcutId =
  | 'bookmarks'
  | 'history'
  | 'downloads'
  | 'extensions'
  | 'settings'
  | 'passwords'
  | 'devtools'

export type NavbarButtonId =
  | 'addSite'
  | 'addCategory'
  | 'installExt'
  | 'cloudSync'
  | 'tools'
  | 'language'
  | 'colorMode'
  | 'diyMode'

export type SettingsSectionId =
  | 'theme'
  | 'background'
  | 'layout'
  | 'typography'
  | 'modules'
  | 'searchAi'
  | 'general'

export type BrowserScheme = 'auto' | 'chrome' | 'brave' | 'edge'

export interface AppSettings {
  siteTitle: string
  activeProfileId: string
  locale: Locale
  categoryViewMode: CategoryViewMode
  viewMode: ViewMode
  defaultCategoryViewMode: CategoryViewMode
  defaultViewMode: ViewMode
  sortMode: SortMode
  defaultCategoryId: string
  diyStyles: Record<string, DiyStyleConfig>
  pureSearchMode: boolean
  mobileListMode: MobileListMode
  showPinned: boolean
  showPinnedLabels: boolean
  showQuickCardBadges: boolean
  showCategoryCounts: boolean
  showCollectedBadge: boolean
  showRecent: boolean
  showFrequent: boolean
  showRandom: boolean
  mergeFrequentRecentCard: boolean
  frequentLimit: number
  recentLimit: number
  quickCardPageSize: number
  quickCardCols: number
  topRowColsDesktop: number
  topRowColsMobile: number
  topRowUniformHeight: boolean
  topRowFixedHeight: number
  navGridColsDesktop: number
  navGridColsMobile: number
  navIconCols: number
  categoryTileUniformHeight: boolean
  categoryTileFixedHeight: number
  showClockCalendar: boolean
  clockTimezones: ClockTimezoneItem[]
  clockShowSeconds: boolean
  clockUse24Hour: boolean
  clockShowWeather: boolean
  clockWeatherCity: string
  clockWeatherUnit: 'c' | 'f'
  clockShowLunarAlmanac: boolean
  clockShowDayHighlights: boolean
  clockStackModules: ClockStackModule[]
  showBoardCard: boolean
  boardTitle: string
  boardIcon: string
  boardMarkdown: string
  boardDocs: BoardDoc[]
  activeBoardDocId: string
  boardAutoRotate: boolean
  boardRotateInterval: number
  showBrowserShortcuts: boolean
  browserScheme: BrowserScheme
  browserShortcuts: Record<BrowserShortcutId, boolean>
  navbarButtons: Record<NavbarButtonId, boolean>
  floatingIconLabels: boolean
  showClickCounts: boolean
  showSiteUrl: boolean
  showSiteDesc: boolean
  showSiteTags: boolean
  showAIBar: boolean
  autoLocalCache: boolean
  rememberStartup: boolean
  startupMode: StartupMode
  uiScale: number
  fontSize: number
  iconSize: number
  iconBoxStyle: IconBoxStyle
  fonts: FontSettings
}

export interface NavigationConfigExport {
  version: 2
  exportedAt: string
  categories: NavCategory[]
  items: NavItem[]
  searchEngines: SearchEngine[]
  profiles: AtmosphereProfile[]
  settings: Partial<AppSettings>
  historyDomains?: HistoryDomainEntry[]
}

export interface ToastNotice {
  id: string
  message: string
  type: 'info' | 'success' | 'warning' | 'error'
  canUndo?: boolean
}

export interface UndoSnapshot {
  label: string
  categories: NavCategory[]
  items: NavItem[]
  searchEngines?: SearchEngine[]
  profiles?: AtmosphereProfile[]
  settings?: AppSettings
}

export type SyncProvider = 'rest' | 'webdav'

export interface CloudSyncConfig {
  provider: SyncProvider
  endpoint: string
  username: string
  password: string
  token: string
  autoSync: boolean
  lastSyncedAt: string | null
}

export interface AiConfig {
  endpoint: string
  apiKey: string
  model: string
}
