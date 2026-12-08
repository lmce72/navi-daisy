export interface FloatingPositionOptions {
  /** Preferred horizontal alignment relative to anchor ('start' = left edges, 'end' = right edges) */
  preferAlign?: 'start' | 'end'
  /** Preferred vertical placement ('bottom' or 'top') */
  preferSide?: 'bottom' | 'top'
  /** Gap between anchor and floating panel in px */
  gap?: number
  /** Viewport edge safety padding in px */
  margin?: number
}

export interface FloatingStyle {
  top: string
  left: string
  maxHeight: string
  visibility?: 'visible' | 'hidden'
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
  } = options

  if (typeof window === 'undefined') {
    return { top: '72px', left: '12px', maxHeight: '80vh', visibility: 'visible' }
  }

  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = window.innerHeight

  const anchorRect =
    anchorEl && anchorEl.isConnected
      ? anchorEl.getBoundingClientRect()
      : null

  // Measure actual rendered box (independent of rem scaling / zoom)
  const rawW = panelEl ? panelEl.offsetWidth || panelEl.getBoundingClientRect().width : 300
  const rawH = panelEl ? panelEl.scrollHeight || panelEl.offsetHeight || panelEl.getBoundingClientRect().height : 320

  const panelW = Math.min(rawW, Math.max(160, vw - margin * 2))
  const maxUsableH = Math.max(180, vh - margin * 2)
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
      // Pick whichever side stays closer to anchor, then clamp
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
    top = Math.max(margin, Math.min(72, vh - panelH - margin))
    maxHeightPx = Math.max(180, vh - top - margin)
  } else {
    const spaceBelow = vh - anchorRect.bottom - gap - margin
    const spaceAbove = anchorRect.top - gap - margin

    const fitsBelow = panelH <= spaceBelow
    const fitsAbove = panelH <= spaceAbove

    if (preferSide === 'bottom') {
      if (fitsBelow || (!fitsAbove && spaceBelow >= spaceAbove)) {
        // Place below anchor; if still taller than spaceBelow, shift up only if anchor is near bottom
        if (spaceBelow >= 220 || spaceBelow >= spaceAbove) {
          top = Math.max(margin, anchorRect.bottom + gap)
          // If content doesn't fit below, allow shifting up cleanly so user sees full menu
          if (top + panelH > vh - margin) {
            top = Math.max(margin, vh - panelH - margin)
          }
          maxHeightPx = Math.max(180, vh - top - margin)
        } else {
          top = Math.max(margin, anchorRect.top - gap - panelH)
          maxHeightPx = Math.max(180, anchorRect.top - gap - top)
        }
      } else {
        // Flip above anchor
        top = Math.max(margin, anchorRect.top - gap - panelH)
        maxHeightPx = Math.max(180, Math.min(maxUsableH, anchorRect.top - gap - margin))
      }
    } else {
      if (fitsAbove || (!fitsBelow && spaceAbove >= spaceBelow)) {
        top = Math.max(margin, anchorRect.top - gap - panelH)
        maxHeightPx = Math.max(180, Math.min(maxUsableH, anchorRect.top - gap - margin))
      } else {
        top = Math.max(margin, anchorRect.bottom + gap)
        if (top + panelH > vh - margin) {
          top = Math.max(margin, vh - panelH - margin)
        }
        maxHeightPx = Math.max(180, vh - top - margin)
      }
    }
  }

  return {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    maxHeight: `${Math.round(Math.min(maxUsableH, Math.max(200, maxHeightPx)))}px`,
    visibility: 'visible',
  }
}
