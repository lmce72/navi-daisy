/**
 * Lightweight, XSS-safe Markdown renderer with support for:
 * - Headings (#, ##, ###), paragraphs, line breaks
 * - Bold, italic, strikethrough, inline code, fenced code blocks
 * - Blockquotes, horizontal rules, ordered/unordered lists, task checkboxes
 * - Links [label](url), images ![alt](url or data:image/...)
 * - Inline icons: icon[lucide:rocket] or icon[mdi:star|#f59e0b]
 */

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function isSafeUrl(url: string, allowDataImage = false): boolean {
  const trimmed = url.trim()
  if (/^https?:\/\//i.test(trimmed)) return true
  if (allowDataImage && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(trimmed)) {
    return true
  }
  return false
}

function iconSpecToImg(spec: string): string {
  const [rawName, rawColor] = spec.split('|').map((s) => s.trim())
  if (!rawName) return ''
  // Support direct safe image URLs inside icon[...]
  const unescaped = rawName.replace(/&amp;/g, '&')
  if (isSafeUrl(unescaped, true)) {
    return `<img src="${unescaped}" alt="icon" class="md-inline-icon" loading="lazy" />`
  }
  // Normalize "lucide:star" or "material-symbols:check_box" -> Iconify SVG URL
  const name = rawName.includes(':') ? rawName : `lucide:${rawName}`
  const colonIdx = name.indexOf(':')
  let prefix = name.slice(0, colonIdx)
  let icon = name.slice(colonIdx + 1)
  try {
    prefix = decodeURIComponent(prefix)
    icon = decodeURIComponent(icon)
  } catch {
    // keep raw if not percent-encoded
  }
  if (!prefix || !icon || !/^[a-z0-9_.-]+$/i.test(prefix) || !/^[a-z0-9_.-]+$/i.test(icon)) {
    return ''
  }
  const colorParam =
    rawColor && /^#[0-9a-f]{3,8}$/i.test(rawColor)
      ? `?color=${encodeURIComponent(rawColor)}`
      : ''
  const src = `https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(icon)}.svg${colorParam}`
  return `<img src="${src}" alt="${escapeHtml(icon)}" class="md-inline-icon" loading="lazy" />`
}

function renderInline(raw: string): string {
  // 1. Extract inline code spans first so their contents aren't parsed
  const codePlaceholders: string[] = []
  let text = raw.replace(/`([^`]+)`/g, (_, code: string) => {
    const idx = codePlaceholders.length
    codePlaceholders.push(`<code class="md-code">${escapeHtml(code)}</code>`)
    return `\u0000CODE${idx}\u0000`
  })

  // 2. Escape remaining HTML
  text = escapeHtml(text)

  // 3. Inline icons: icon[lucide:rocket] or icon[lucide:star|#f59e0b]
  text = text.replace(/icon\[([^\]]+)\]/g, (_, spec: string) => iconSpecToImg(spec))

  // 4. Images: ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt: string, url: string) => {
    const cleanUrl = url.replace(/&amp;/g, '&')
    if (!isSafeUrl(cleanUrl, true)) return escapeHtml(alt)
    return `<img src="${cleanUrl}" alt="${alt}" class="md-img" loading="lazy" />`
  })

  // 5. Links: [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
    const cleanUrl = url.replace(/&amp;/g, '&')
    if (!isSafeUrl(cleanUrl, false)) return label
    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="md-link">${label}</a>`
  })

  // 6. Bold, italic, strikethrough
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>')
  text = text.replace(/~~([^~]+)~~/g, '<del class="opacity-65">$1</del>')
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')

  // 7. Restore code spans
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx: string) => codePlaceholders[Number(idx)] ?? '')

  return text
}

export function renderMarkdown(source: string): string {
  if (!source || !source.trim()) return ''

  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let i = 0
  let taskIndex = 0

  while (i < lines.length) {
    const line = lines[i]!

    // Fenced code block
    if (/^```/.test(line.trim())) {
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !/^```/.test(lines[i]!.trim())) {
        codeLines.push(lines[i]!)
        i += 1
      }
      i += 1 // skip closing ```
      out.push(`<pre class="md-pre"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`)
      continue
    }

    // Blank line
    if (!line.trim()) {
      i += 1
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      out.push('<hr class="md-hr" />')
      i += 1
      continue
    }

    // Headings
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/)
    if (hMatch) {
      const level = hMatch[1]!.length
      const cls =
        level === 1
          ? 'text-base font-bold mt-1.5 mb-1'
          : level === 2
            ? 'text-sm font-bold mt-1.5 mb-0.5'
            : 'text-xs font-semibold uppercase tracking-wide opacity-80 mt-1 mb-0.5'
      out.push(`<h${level} class="${cls}">${renderInline(hMatch[2]!)}</h${level}>`)
      i += 1
      continue
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i]!)) {
        quoteLines.push(lines[i]!.replace(/^>\s?/, ''))
        i += 1
      }
      out.push(
        `<blockquote class="md-quote">${quoteLines.map((q) => renderInline(q)).join('<br />')}</blockquote>`,
      )
      continue
    }

    // Unordered / Task list
    if (/^[-*+]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i]!)) {
        const body = lines[i]!.replace(/^[-*+]\s+/, '')
        const taskMatch = body.match(/^\[([ xX])\]\s*(.*)$/)
        if (taskMatch) {
          const checked = taskMatch[1]!.toLowerCase() === 'x'
          const idx = taskIndex++
          items.push(
            `<li class="md-task-item"><label class="inline-flex items-start gap-1.5 cursor-pointer"><input type="checkbox" class="checkbox checkbox-primary checkbox-xs mt-0.5 shrink-0" data-md-task="${idx}" ${checked ? 'checked' : ''} /><span class="${checked ? 'line-through opacity-55' : ''}">${renderInline(taskMatch[2]!)}</span></label></li>`,
          )
        } else {
          items.push(`<li class="md-li">${renderInline(body)}</li>`)
        }
        i += 1
      }
      out.push(`<ul class="md-ul">${items.join('')}</ul>`)
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i]!)) {
        const body = lines[i]!.replace(/^\d+\.\s+/, '')
        items.push(`<li class="md-li">${renderInline(body)}</li>`)
        i += 1
      }
      out.push(`<ol class="md-ol">${items.join('')}</ol>`)
      continue
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i]!.trim() &&
      !/^(#{1,3}\s+|>\s?|[-*+]\s+|\d+\.\s+|```|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i]!)
    ) {
      paraLines.push(lines[i]!)
      i += 1
    }
    out.push(`<p class="md-p">${paraLines.map((p) => renderInline(p)).join('<br />')}</p>`)
  }

  return out.join('')
}

/**
 * Toggle the N-th markdown task checkbox (- [ ] <-> - [x]) in source text,
 * skipping any lines inside fenced code blocks so indices match renderMarkdown().
 */
export function toggleMarkdownTask(source: string, targetIndex: number): string {
  const lines = source.split('\n')
  let idx = 0
  let inFence = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (/^```/.test(line.trim())) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = line.match(/^([-*+]\s+\[)([ xX])(\])(.*)$/)
    if (match) {
      if (idx === targetIndex) {
        lines[i] = `${match[1]}${match[2]!.toLowerCase() === 'x' ? ' ' : 'x'}${match[3]}${match[4]}`
        break
      }
      idx += 1
    }
  }
  return lines.join('\n')
}
