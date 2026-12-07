/* AstroScope Navi Content-Script History Bridge (only on navi-daisy.rss-cf-proxy.workers.dev) */
(() => {
  window.addEventListener('message', (event) => {
    if (event.source !== window) return
    const data = event.data
    if (!data || data.type !== 'ASTROSCOPE_REQUEST_HISTORY') return
    try {
      chrome.runtime.sendMessage(
        {
          type: 'ASTROSCOPE_FETCH_HISTORY',
          days: data.days || 30,
          maxResults: data.maxResults || 800,
          text: data.text || '',
        },
        (resp) => {
          if (chrome.runtime.lastError || !resp?.ok) return
          window.postMessage(
            {
              type: 'ASTROSCOPE_HISTORY_RESPONSE',
              requestId: data.requestId || '',
              items: resp.items || [],
            },
            window.location.origin,
          )
        },
      )
    } catch {
      // Extension context invalidated or unavailable
    }
  })
})()
