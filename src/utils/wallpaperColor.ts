import { getOrCacheBlobUrl } from './localCache'

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0)
        break
      case gn:
        h = (bn - rn) / d + 2
        break
      case bn:
        h = (rn - gn) / d + 4
        break
    }
    h *= 60
  }
  return [h, s, l]
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

/**
 * Extract up to 5 harmonic, vibrant dominant accent colors from a wallpaper image
 * (Material You / Win11 style hue-bucket scoring).
 */
export async function extractWallpaperPalette(imageSrc: string): Promise<string[]> {
  const trimmed = (imageSrc || '').trim()
  if (!trimmed || typeof document === 'undefined') return []

  const usableSrc = /^https?:\/\//i.test(trimmed) ? await getOrCacheBlobUrl(trimmed) : trimmed

  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onerror = () => resolve([])
    img.onload = () => {
      try {
        const size = 48
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve([])
          return
        }
        ctx.drawImage(img, 0, 0, size, size)
        const { data } = ctx.getImageData(0, 0, size, size)

        // 24 hue buckets (15 degrees each)
        const buckets = Array.from({ length: 24 }, () => ({
          r: 0,
          g: 0,
          b: 0,
          weight: 0,
          count: 0,
        }))

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3]!
          if (a < 128) continue
          const r = data[i]!
          const g = data[i + 1]!
          const b = data[i + 2]!
          const [h, s, l] = rgbToHsl(r, g, b)
          // Skip near-black, near-white, and dull gray pixels
          if (l < 0.1 || l > 0.92 || s < 0.14) continue

          const idx = Math.floor(((h % 360) + 360) % 360 / 15) % 24
          const lFactor = 1 - Math.abs(l - 0.52) * 1.4
          const w = (0.35 + s * 1.65) * Math.max(0.2, lFactor)
          const bucket = buckets[idx]!
          bucket.r += r * w
          bucket.g += g * w
          bucket.b += b * w
          bucket.weight += w
          bucket.count += 1
        }

        const ranked = buckets
          .map((b, idx) => ({ ...b, hueBucket: idx }))
          .filter((b) => b.weight > 0 && b.count >= 3)
          .sort((a, b) => b.weight - a.weight)

        // Pick up to 5 well-separated hues (at least 30deg apart)
        const chosen: typeof ranked = []
        for (const cand of ranked) {
          const tooClose = chosen.some((c) => {
            const diff = Math.abs(c.hueBucket - cand.hueBucket)
            return Math.min(diff, 24 - diff) < 2
          })
          if (!tooClose) chosen.push(cand)
          if (chosen.length >= 5) break
        }

        const palette = chosen.map((c) =>
          rgbToHex(c.r / c.weight, c.g / c.weight, c.b / c.weight),
        )
        resolve(palette)
      } catch {
        resolve([])
      }
    }
    img.src = usableSrc
  })
}
