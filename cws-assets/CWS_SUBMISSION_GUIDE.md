# Chrome Web Store 提交指南（Unlisted 不公开列出）

本目录已备齐所有过审素材，按下面 4 步直接复制粘贴提交即可：

- **上传扩展包**：`../astroscope-navi-extension.zip`
- **商店图标（128×128 PNG）**：`./store-icon-128x128.png`
- **商店截图（1280×800 RGB PNG，无透明通道）**：`./screenshot-1280x800.png`
- **隐私政策链接**：`https://navi-daisy.rss-cf-proxy.workers.dev/privacy.html`

---

## 1. 打开开发者后台并上传压缩包
1. 访问 https://chrome.google.com/webstore/devconsole （首次需支付一次性 \$5 注册费）。
2. 点击 **Add new item（新增扩展程序）** → 上传 `astroscope-navi-extension.zip`。

---

## 2. Store Listing（商品详情）
- **Title**：`AstroScope Navi`
- **Summary（一句话简介）**：
  `Accent-driven personal New Tab navigation homepage with adaptive glass themes, multi-view bookmarks, Markdown board, and cloud sync.`
- **Detailed Description（详细说明）**：
```text
AstroScope Navi replaces your browser New Tab with a fast, customizable personal navigation workspace:

- Accent-Driven Adaptive Themes: Automatic WCAG contrast adaptation and frosted-glass vibrancy for Light & Dark modes, plus wallpaper color extraction.
- Four Flexible Views: Switch instantly between Tile, Icon, List, and Category Grid views with tag filtering, drag-and-drop sorting, and batch actions.
- Quick Access & Search Hub: Pinned bookmarks, Most Visited & Recently Visited cards, live search autocomplete, search keyword history, and built-in browser history search.
- Personal Markdown Board: Pin checklists, notes, inline icons, and images right on your New Tab.
- Local-First Cache & Optional Cloud Sync: Instant offline loading via IndexedDB + permanent favicon caching, with optional bidirectional sync to your own Cloudflare KV or WebDAV endpoint.
```
- **Category**：`Productivity`（效率）
- **Language**：`Chinese (Simplified)` 或 `English`
- **Store Icon**：上传 `cws-assets/store-icon-128x128.png`
- **Screenshots**：上传 `cws-assets/screenshot-1280x800.png`

---

## 3. Privacy Practices（隐私权规范 — 决定一次过审的关键）
- **Single Purpose Description（单一用途说明）**：
```text
AstroScope Navi serves the single purpose of replacing the browser New Tab page with a customizable personal bookmark and navigation homepage.
```
- **`history` 权限理由（Permission Justification）**：
```text
The history permission is used exclusively locally inside the browser to display the user's most-visited and recently-visited domains on the New Tab page and to power the built-in History search tab. Browsing history is never uploaded, logged, or shared with any third party.
```
- **`storage` 权限理由（Permission Justification）**：
```text
The storage permission is used locally via chrome.storage.local to persist user extension preferences, including local-first homepage mode (enabled by default), optional custom homepage URL, homepage scope, and web history bridge toggle.
```
- **Host / Content Script Scope Justification（内容脚本域名说明）**：
```text
The content script is strictly limited to https://navi-daisy.rss-cf-proxy.workers.dev/* to bridge local browser history queries to the official web version when the user enables Web History Bridge in the extension popup.
```
- **Are you using remote code?（是否使用远程代码）**：
  选择 **`No, I am not using remote code`**（所有 JS/CSS 均已打包在扩展本地）。
- **Data Usage（数据使用声明）**：
  - 勾选 **`Web history`**（因为使用了 `history` 权限）。
  - 勾选下方 3 项合规承诺（不出售数据、不用于与核心功能无关的用途、不用于信用评估/借贷）。
- **Privacy Policy URL**：
  `https://navi-daisy.rss-cf-proxy.workers.dev/privacy.html`

---

## 4. Distribution（分发设置 — 设置为不公开）
- **Visibility（可见性）**：选择 **`Unlisted`（不公开列出）**
  - 不会被公开搜索到，仅凭你的商店链接安装；
  - 安装后，所有登录了相同同步链的 Chrome / Brave 桌面设备会自动同步安装并随后续发版自动静默更新。
- 点击右上角 **Submit for review（提交审核）**，通常 1–3 个工作日通过。
