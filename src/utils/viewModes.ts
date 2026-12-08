import type { CategoryViewMode, LegacyViewMode, Locale, ViewMode } from '../types/navigation'

/**
 * Compatibility matrix between Category View (类视图) and Site View (类内网址视图):
 * - Category = 'list' (单行全宽列表): supports all site views ('tile' | 'icon' | 'list')
 * - Category = 'tile' (多行磁贴卡片): supports 'icon' | 'list' ('tile' blocked to avoid cramped nested tiles)
 * - Category = 'icon' (分类图标文件夹): supports 'icon' | 'list' ('tile' blocked to keep icon-folder focus compact)
 */
export function isViewComboAllowed(catMode: CategoryViewMode, siteMode: ViewMode): boolean {
  if (catMode === 'list') return true
  return siteMode !== 'tile'
}

export function getViewComboBlockedReason(
  catMode: CategoryViewMode,
  siteMode: ViewMode,
  locale: Locale,
  changing: 'category' | 'site',
): string {
  if (isViewComboAllowed(catMode, siteMode)) return ''
  if (locale === 'zh') {
    if (changing === 'site') {
      return catMode === 'tile'
        ? '类视图为「多行磁贴」时不可选类内磁贴，请先将类视图切为「单行列表」'
        : '类视图为「图标」时不可选类内磁贴，请先将类视图切为「单行列表」'
    }
    return '类内视图为「磁贴」时仅支持「单行列表」类视图，请先将类内视图切为「图标」或「列表」'
  }
  if (changing === 'site') {
    return 'Tile site view requires Single-Row List category view'
  }
  return 'Switch site view to Icon or List first to use this category view'
}

export function normalizeViewModes(
  rawCatMode?: CategoryViewMode,
  rawSiteMode?: LegacyViewMode,
): { categoryViewMode: CategoryViewMode; viewMode: ViewMode } {
  let categoryViewMode: CategoryViewMode =
    rawCatMode === 'icon' || rawCatMode === 'tile' || rawCatMode === 'list' ? rawCatMode : 'list'
  let viewMode: ViewMode =
    rawSiteMode === 'tile' || rawSiteMode === 'icon' || rawSiteMode === 'list' ? rawSiteMode : 'tile'

  // Seamless migration for legacy configs that used viewMode: 'category'
  if (rawSiteMode === 'category') {
    categoryViewMode = 'tile'
    viewMode = 'list'
  }

  if (!isViewComboAllowed(categoryViewMode, viewMode)) {
    viewMode = 'list'
  }

  return { categoryViewMode, viewMode }
}
