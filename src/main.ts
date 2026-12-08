import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

interface ExtPrefs {
  useLocalMode?: boolean
  customHomeUrl?: string
  scope?: 'newtab' | 'popup_only'
}

function mountApp() {
  const rootEl = document.getElementById('app')
  if (!rootEl) return
  try {
    const app = createApp(App)
    app.config.errorHandler = (err) => {
      console.error('[AstroScope Navi] Runtime error:', err)
    }
    app.mount(rootEl)
  } catch (err) {
    console.error('[AstroScope Navi] Mount failed:', err)
    rootEl.innerHTML =
      '<div style="font-family:system-ui,sans-serif;padding:32px;max-width:420px;margin:48px auto;text-align:center">' +
      '<h2 style="margin:0 0 12px">AstroScope Navi</h2>' +
      '<p style="opacity:.75;font-size:14px;margin:0 0 16px">检测到本地缓存异常，点击下方按钮即可安全恢复并重新加载。</p>' +
      '<button id="astro-recover-btn" style="padding:8px 16px;border-radius:999px;border:none;background:#4c78dd;color:#fff;cursor:pointer;font-size:14px">清理缓存并刷新</button>' +
      '</div>'
    document.getElementById('astro-recover-btn')?.addEventListener('click', () => {
      try {
        localStorage.clear()
      } catch {
        // ignore
      }
      window.location.reload()
    })
  }
}

function boot() {
  const chromeApi = (window as unknown as {
    chrome?: {
      storage?: {
        local?: {
          get: (key: string, cb: (res: Record<string, ExtPrefs | undefined>) => void) => void
        }
      }
    }
  }).chrome

  if (
    window.location.protocol === 'chrome-extension:' &&
    chromeApi?.storage?.local
  ) {
    let settled = false
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true
        mountApp()
      }
    }, 150)

    try {
      chromeApi.storage.local.get('astroscope_ext_prefs', (res) => {
        if (settled) return
        settled = true
        window.clearTimeout(fallbackTimer)
        const prefs = res?.astroscope_ext_prefs
        if (
          prefs &&
          prefs.useLocalMode === false &&
          prefs.scope !== 'popup_only' &&
          typeof prefs.customHomeUrl === 'string' &&
          /^https?:\/\/.+/i.test(prefs.customHomeUrl.trim())
        ) {
          window.location.replace(prefs.customHomeUrl.trim())
          return
        }
        mountApp()
      })
      return
    } catch {
      window.clearTimeout(fallbackTimer)
    }
  }

  mountApp()
}

boot()

// Register Service Worker for instant offline/local app-shell & font/icon caching on http(s)://
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
