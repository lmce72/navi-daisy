/* AstroScope Navi MV3 Popup & Options Controller (CSP-compliant, no inline script) */
(() => {
  const STORAGE_KEY = 'astroscope_ext_prefs'
  const DEFAULT_PREFS = {
    useLocalMode: true,
    customHomeUrl: 'https://navi-daisy.rss-cf-proxy.workers.dev/',
    scope: 'newtab', // 'newtab' | 'popup_only'
    enableWebHistoryBridge: true,
  }

  const isZh = (chrome.i18n?.getUILanguage?.() || navigator.language || 'zh').toLowerCase().startsWith('zh')

  const copy = isZh
    ? {
        localTitle: '本地化极速主页',
        localDesc: '默认开启，零延迟加载内置离线主页',
        homeUrlLabel: '自定义主页地址（关闭本地化时生效）',
        scopeLabel: '主页生效范围',
        scopeNewtab: '新标签页 + 扩展图标打开',
        scopePopup: '仅扩展图标打开（新标签页保持本地）',
        bridgeTitle: '网页版历史记录桥接',
        bridgeDesc: '允许在线版读取本机常访/最近历史（仅限官方域名）',
        openHome: '打开主页',
        save: '保存设置',
        saved: '设置已保存，新标签页立即生效',
        invalidUrl: '请输入以 http:// 或 https:// 开头的有效主页地址',
      }
    : {
        localTitle: 'Local-First Homepage',
        localDesc: 'Enabled by default for instant offline startup',
        homeUrlLabel: 'Custom Homepage URL (when local mode is off)',
        scopeLabel: 'Homepage Scope',
        scopeNewtab: 'New Tab + Toolbar Action',
        scopePopup: 'Toolbar Action Only (New Tab stays local)',
        bridgeTitle: 'Web History Bridge',
        bridgeDesc: 'Share local browser history with the official web app',
        openHome: 'Open Home',
        save: 'Save Settings',
        saved: 'Saved. Applies to new tabs immediately.',
        invalidUrl: 'Please enter a valid http:// or https:// URL',
      }

  const el = (id) => document.getElementById(id)

  function applyLocale() {
    el('tLocalTitle').textContent = copy.localTitle
    el('tLocalDesc').textContent = copy.localDesc
    el('tHomeUrlLabel').textContent = copy.homeUrlLabel
    el('tScopeLabel').textContent = copy.scopeLabel
    el('tScopeNewtab').textContent = copy.scopeNewtab
    el('tScopePopup').textContent = copy.scopePopup
    el('tBridgeTitle').textContent = copy.bridgeTitle
    el('tBridgeDesc').textContent = copy.bridgeDesc
    el('openHomeBtn').textContent = copy.openHome
    el('saveBtn').textContent = copy.save

    try {
      const manifest = chrome.runtime.getManifest()
      if (manifest?.version) {
        el('versionBadge').textContent = `v${manifest.version}`
      }
    } catch {
      // ignore
    }
  }

  function setStatus(text, kind) {
    const node = el('statusMsg')
    node.textContent = text
    node.className = `status ${kind || ''}`
  }

  function syncDisabledState() {
    const localChecked = el('useLocalMode').checked
    el('customHomeUrl').disabled = localChecked
  }

  function loadPrefs() {
    chrome.storage.local.get(STORAGE_KEY, (res) => {
      const prefs = { ...DEFAULT_PREFS, ...(res?.[STORAGE_KEY] || {}) }
      el('useLocalMode').checked = prefs.useLocalMode !== false
      el('customHomeUrl').value = prefs.customHomeUrl || DEFAULT_PREFS.customHomeUrl
      el('homeScope').value = prefs.scope === 'popup_only' ? 'popup_only' : 'newtab'
      el('enableWebHistoryBridge').checked = prefs.enableWebHistoryBridge !== false
      syncDisabledState()
    })
  }

  function readForm() {
    const useLocalMode = el('useLocalMode').checked
    const customHomeUrl = el('customHomeUrl').value.trim() || DEFAULT_PREFS.customHomeUrl
    const scope = el('homeScope').value === 'popup_only' ? 'popup_only' : 'newtab'
    const enableWebHistoryBridge = el('enableWebHistoryBridge').checked
    return { useLocalMode, customHomeUrl, scope, enableWebHistoryBridge }
  }

  function savePrefs() {
    const prefs = readForm()
    if (!prefs.useLocalMode && !/^https?:\/\/.+/i.test(prefs.customHomeUrl)) {
      setStatus(copy.invalidUrl, 'err')
      return
    }
    chrome.storage.local.set({ [STORAGE_KEY]: prefs }, () => {
      setStatus(copy.saved, 'ok')
    })
  }

  function openHome() {
    const prefs = readForm()
    const targetUrl =
      !prefs.useLocalMode && /^https?:\/\/.+/i.test(prefs.customHomeUrl)
        ? prefs.customHomeUrl
        : chrome.runtime.getURL('index.html')
    chrome.tabs.create({ url: targetUrl })
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyLocale()
    loadPrefs()
    el('useLocalMode').addEventListener('change', syncDisabledState)
    el('saveBtn').addEventListener('click', savePrefs)
    el('openHomeBtn').addEventListener('click', openHome)
  })
})()
