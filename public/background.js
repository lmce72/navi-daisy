/* AstroScope Navi MV3 Background Service Worker:
 * Serves local chrome.history queries to the AstroScope Navi web app
 * (https://navi-daisy.rss-cf-proxy.workers.dev) when installed alongside it.
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'ASTROSCOPE_FETCH_HISTORY') return false
  const days = Number(message.days) || 30
  const maxResults = Number(message.maxResults) || 800
  const text = typeof message.text === 'string' ? message.text : ''
  const startTime = Date.now() - 1000 * 60 * 60 * 24 * days

  chrome.history.search({ text, startTime, maxResults }, (results) => {
    if (chrome.runtime.lastError) {
      sendResponse({ ok: false, items: [] })
      return
    }
    sendResponse({ ok: true, items: Array.isArray(results) ? results : [] })
  })
  return true
})
