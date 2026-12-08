/**
 * Lightweight, XSS-safe Markdown + Safe-HTML renderer with support for:
 * - Headings (#, ##, ###), paragraphs, preserved blank lines, line breaks
 * - Bold, italic, strikethrough, inline code, fenced code blocks
 * - Blockquotes, horizontal rules, ordered/unordered lists, task checkboxes
 * - Links [label](url), images ![alt](url or data:image/...)
 * - Inline icons: icon[lucide:rocket] or icon[mdi:star|#f59e0b]
 * - Whitelisted safe HTML tags (e.g. <span style="font-size:1.5em">, <big>, <small>,
 *   <font>, <mark>, <u>, <sub>, <sup>, <br>, <center>, <div>, <details>, <summary>)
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

const SAFE_HTML_TAGS = new Set([
  'span',
  'big',
  'small',
  'font',
  'mark',
  'u',
  's',
  'del',
  'ins',
  'sub',
  'sup',
  'b',
  'strong',
  'i',
  'em',
  'kbd',
  'code',
  'br',
  'hr',
  'a',
  'img',
  'abbr',
  'div',
  'p',
  'center',
  'details',
  'summary',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'ul',
  'ol',
  'li',
])

const VOID_HTML_TAGS = new Set(['br', 'hr', 'img'])

const SAFE_CSS_PROPS = new Set([
  'font-size',
  'font-weight',
  'font-style',
  'color',
  'background',
  'background-color',
  'text-decoration',
  'text-align',
  'letter-spacing',
  'line-height',
  'padding',
  'padding-left',
  'padding-right',
  'padding-top',
  'padding-bottom',
  'margin',
  'margin-left',
  'margin-right',
  'margin-top',
  'margin-bottom',
  'border',
  'border-radius',
  'opacity',
  'display',
  'gap',
  'align-items',
  'justify-content',
  'width',
  'max-width',
  'height',
  'max-height',
])

function sanitizeCssStyle(rawStyle: string): string {
  const safeDecls: string[] = []
  for (const part of rawStyle.split(';')) {
    const colon = part.indexOf(':')
    if (colon <= 0) continue
    const prop = part.slice(0, colon).trim().toLowerCase()
    const val = part.slice(colon + 1).trim()
    if (!SAFE_CSS_PROPS.has(prop) || !val) continue
    if (/url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:/i.test(val)) continue
    safeDecls.push(`${prop}: ${val}`)
  }
  return safeDecls.join('; ')
}

function sanitizeSafeHtmlTag(rawTag: string): string | null {
  const match = rawTag.match(/^<\s*(\/?)\s*([a-z][a-z0-9]*)([\s\S]*?)(\/?)\s*>$/i)
  if (!match) return null
  const isClosing = match[1] === '/'
  const tagName = match[2]!.toLowerCase()
  const attrStr = match[3] || ''
  const isSelfClosing = match[4] === '/' || VOID_HTML_TAGS.has(tagName)

  if (!SAFE_HTML_TAGS.has(tagName)) return null
  if (isClosing) {
    return VOID_HTML_TAGS.has(tagName) ? '' : `</${tagName}>`
  }

  const safeAttrs: string[] = []
  const attrRegex = /([a-z][a-z0-9-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gi
  let m: RegExpExecArray | null
  while ((m = attrRegex.exec(attrStr)) !== null) {
    const name = m[1]!.toLowerCase()
    const value = (m[2] ?? m[3] ?? m[4] ?? '').trim()
    if (name.startsWith('on')) continue

    if (name === 'style') {
      const cleaned = sanitizeCssStyle(value)
      if (cleaned) safeAttrs.push(`style="${escapeHtml(cleaned)}"`)
    } else if (name === 'href' && tagName === 'a') {
      if (isSafeUrl(value, false)) {
        safeAttrs.push(`href="${escapeHtml(value)}"`, 'target="_blank"', 'rel="noopener noreferrer"')
      }
    } else if (name === 'src' && tagName === 'img') {
      if (isSafeUrl(value, true)) {
        safeAttrs.push(`src="${escapeHtml(value)}"`, 'loading="lazy"')
      }
    } else if (
      name === 'color' ||
      name === 'size' ||
      name === 'align' ||
      name === 'title' ||
      name === 'alt' ||
      name === 'width' ||
      name === 'height'
    ) {
      if (value && !/[<>]/.test(value)) {
        safeAttrs.push(`${name}="${escapeHtml(value)}"`)
      }
    } else if (name === 'open' && tagName === 'details') {
      safeAttrs.push('open')
    }
  }

  const attrsOut = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : ''
  return isSelfClosing ? `<${tagName}${attrsOut} />` : `<${tagName}${attrsOut}>`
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

  // 2. Extract whitelisted safe HTML tags before escaping remaining HTML
  const htmlPlaceholders: string[] = []
  text = text.replace(/<\/?[a-z][a-z0-9]*(?:\s+[^<>]*)?\/?>/gi, (tag) => {
    const sanitized = sanitizeSafeHtmlTag(tag)
    if (sanitized === null) return tag // unsafe tag will be HTML-escaped in step 3
    const idx = htmlPlaceholders.length
    htmlPlaceholders.push(sanitized)
    return `\u0000HTML${idx}\u0000`
  })

  // 3. Escape remaining HTML (blocks <script>, <iframe>, etc.)
  text = escapeHtml(text)

  // 4. Inline icons, images, and links are protected in placeholders so
  //    bold/italic/strikethrough regexes never corrupt URLs containing __, ~~, or *
  const linkPlaceholders: string[] = []
  const stashLink = (html: string): string => {
    const idx = linkPlaceholders.length
    linkPlaceholders.push(html)
    return `\u0000LINK${idx}\u0000`
  }

  // 4a. Inline icons: icon[lucide:rocket] or icon[lucide:star|#f59e0b]
  text = text.replace(/icon\[([^\]]+)\]/g, (_, spec: string) => stashLink(iconSpecToImg(spec)))

  // 5. Images: ![alt](url) (alt is already HTML-escaped from step 3)
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt: string, url: string) => {
    const cleanUrl = url.replace(/&amp;/g, '&')
    if (!isSafeUrl(cleanUrl, true)) return alt
    return stashLink(`<img src="${cleanUrl}" alt="${alt}" class="md-img" loading="lazy" />`)
  })

  // 6. Links: [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
    const cleanUrl = url.replace(/&amp;/g, '&')
    if (!isSafeUrl(cleanUrl, false)) return label
    return stashLink(`<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="md-link">${label}</a>`)
  })

  // 7. Bold, italic, strikethrough
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>')
  text = text.replace(/~~([^~]+)~~/g, '<del class="opacity-65">$1</del>')
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')

  // 8. Restore links/images, whitelisted HTML tags, and code spans
  text = text.replace(/\u0000LINK(\d+)\u0000/g, (_, idx: string) => linkPlaceholders[Number(idx)] ?? '')
  text = text.replace(/\u0000HTML(\d+)\u0000/g, (_, idx: string) => htmlPlaceholders[Number(idx)] ?? '')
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

    // Blank line: preserve explicit empty lines as real vertical line breaks!
    if (!line.trim()) {
      if (out.length > 0) {
        out.push('<div class="md-blank-line" aria-hidden="true"></div>')
      }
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
