import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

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

mountApp()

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
