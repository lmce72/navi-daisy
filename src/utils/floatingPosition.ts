export interface FloatingPositionOptions {
  /** Preferred horizontal alignment relative to anchor ('start' = left edges, 'end' = right edges) */
  preferAlign?: 'start' | 'end'
  /** Preferred vertical placement ('bottom' or 'top') */
  preferSide?: 'bottom' | 'top'
  /** Gap between anchor and floating panel in px */
  gap?: number
  /** Viewport edge safety padding in px */
  margin?: number
  /** Prevent floating panel from overlapping the sticky TopNavbar (default true) */
  avoidNavbar?: boolean
}

export interface FloatingStyle {
  top: string
  left: string
  maxHeight: string
  maxWidth: string
  visibility?: 'visible' | 'hidden'
}

export function getNavbarHeightPx(): number {
  if (typeof window === 'undefined') return 64
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--navbar-height').trim()
  const parsed = Number.parseFloat(raw)
  if (Number.isFinite(parsed) && parsed > 0) return parsed
  const header = document.querySelector<HTMLElement>('header[data-top-navbar="true"]')
  if (header) {
    const h = header.getBoundingClientRect().height
    if (h > 0) return h
  }
  return 64
}

/**
 * ResizeObserver wrapper that schedules callbacks inside requestAnimationFrame
 * to avoid Chrome's "ResizeObserver loop completed with undelivered notifications."
 */
export function observeResizeSafe(
  el: Element,
  callback: () => void,
): ResizeObserver | null {
  if (typeof ResizeObserver === 'undefined') return null
  let rafId = 0
  const ro = new ResizeObserver(() => {
    if (rafId) window.cancelAnimationFrame(rafId)
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      callback()
    })
  })
  ro.observe(el)
  const origDisconnect = ro.disconnect.bind(ro)
  ro.disconnect = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    origDisconnect()
  }
  return ro
}

/**
 * Computes viewport-safe fixed coordinates by measuring the ACTUAL rendered
 * panel dimensions (so scaled root font-size / zoom / dynamic height never
 * cause clipping or rigid misalignment). Auto-flips horizontally & vertically
 * whenever the preferred side lacks room, then strictly clamps inside viewport.
 */
export function computeFloatingStyle(
  anchorEl: HTMLElement | null,
  panelEl: HTMLElement | null,
  options: FloatingPositionOptions = {},
): FloatingStyle {
  const {
    preferAlign = 'end',
    preferSide = 'bottom',
    gap = 8,
    margin = 12,
    avoidNavbar = true,
  } = options

  if (typeof window === 'undefined') {
    return {
      top: '72px',
      left: '12px',
      maxHeight: '80vh',
      maxWidth: 'calc(100vw - 24px)',
      visibility: 'visible',
    }
  }

  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight

  const anchorRect =
    anchorEl && anchorEl.isConnected
      ? anchorEl.getBoundingClientRect()
      : null

  const navbarH = avoidNavbar ? getNavbarHeightPx() : 0
  // Only reserve TopNavbar height if the anchor isn't inside TopNavbar itself
  const minTop =
    avoidNavbar && (!anchorRect || anchorRect.top >= navbarH - 12)
      ? Math.max(margin, Math.round(navbarH + 6))
      : margin

  const maxAllowedW = Math.max(160, vw - margin * 2)

  // Measure actual rendered box (independent of rem scaling / zoom)
  const rawW = panelEl ? panelEl.offsetWidth || panelEl.getBoundingClientRect().width : 300
  const rawH = panelEl ? panelEl.scrollHeight || panelEl.offsetHeight || panelEl.getBoundingClientRect().height : 320

  const panelW = Math.min(rawW, maxAllowedW)
  const maxUsableH = Math.max(180, vh - minTop - margin)
  const panelH = Math.min(rawH, maxUsableH)

  // --- 1. Horizontal auto-alignment + strict viewport clamp ---
  let left: number
  if (!anchorRect) {
    left = (vw - panelW) / 2
  } else if (preferAlign === 'end') {
    const endLeft = anchorRect.right - panelW
    const startLeft = anchorRect.left
    if (endLeft >= margin) {
      left = endLeft
    } else if (startLeft + panelW <= vw - margin) {
      left = startLeft
    } else {
      left = endLeft
    }
  } else {
    const startLeft = anchorRect.left
    const endLeft = anchorRect.right - panelW
    if (startLeft + panelW <= vw - margin) {
      left = startLeft
    } else if (endLeft >= margin) {
      left = endLeft
    } else {
      left = startLeft
    }
  }
  left = Math.max(margin, Math.min(left, vw - panelW - margin))

  // --- 2. Vertical auto-flip + strict viewport clamp ---
  let top: number
  let maxHeightPx = maxUsableH

  if (!anchorRect) {
    top = Math.max(minTop, Math.min(minTop + 8, vh - panelH - margin))
    maxHeightPx = Math.max(180, vh - top - margin)
  } else {
    const clampedAnchorBottom = Math.min(vh - margin, Math.max(minTop, anchorRect.bottom))
    const clampedAnchorTop = Math.min(vh - margin, Math.max(minTop, anchorRect.top))
    const spaceBelow = vh - clampedAnchorBottom - gap - margin
    const spaceAbove = clampedAnchorTop - gap - minTop

    const fitsBelow = panelH <= spaceBelow
    const fitsAbove = panelH <= spaceAbove

    if (preferSide === 'bottom') {
      if (fitsBelow || (!fitsAbove && spaceBelow >= spaceAbove)) {
        if (spaceBelow >= 200 || spaceBelow >= spaceAbove) {
          top = Math.max(minTop, clampedAnchorBottom + gap)
          if (top + panelH > vh - margin) {
            top = Math.max(minTop, vh - panelH - margin)
          }
          maxHeightPx = Math.max(180, vh - top - margin)
        } else {
          top = Math.max(minTop, clampedAnchorTop - gap - panelH)
          maxHeightPx = Math.max(180, Math.min(maxUsableH, clampedAnchorTop - gap - minTop))
        }
      } else {
        top = Math.max(minTop, clampedAnchorTop - gap - panelH)
        maxHeightPx = Math.max(180, Math.min(maxUsableH, clampedAnchorTop - gap - minTop))
      }
    } else {
      if (fitsAbove || (!fitsBelow && spaceAbove >= spaceBelow)) {
        top = Math.max(minTop, clampedAnchorTop - gap - panelH)
        maxHeightPx = Math.max(180, Math.min(maxUsableH, clampedAnchorTop - gap - minTop))
      } else {
        top = Math.max(minTop, clampedAnchorBottom + gap)
        if (top + panelH > vh - margin) {
          top = Math.max(minTop, vh - panelH - margin)
        }
        maxHeightPx = Math.max(180, vh - top - margin)
      }
    }
  }

  // Final strict viewport clamp (prevents off-screen popovers when anchor scrolls past edges)
  const finalMaxH = Math.round(Math.min(maxUsableH, Math.max(180, maxHeightPx)))
  const effectiveH = Math.min(panelH, finalMaxH)
  top = Math.max(minTop, Math.min(top, Math.max(minTop, vh - effectiveH - margin)))
  const clampedMaxH = Math.round(Math.min(maxUsableH, Math.max(180, vh - top - margin)))

  return {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    maxHeight: `${clampedMaxH}px`,
    maxWidth: `${Math.round(maxAllowedW)}px`,
    visibility: 'visible',
  }
}
