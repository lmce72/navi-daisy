# Navi Daisy

基于 **Bun + Vite + Vue 3 + TypeScript + Tailwind CSS v4 + daisyUI v5** 构建的个人导航主页网站，支持作为独立网页或直接作为 Chrome / Edge 扩展顶替浏览器新标签页。

## 核心特性

- **daisyUI v5 主题与组件**：内置 18 套亮暗主题实时切换，提示框与浮层自适应明暗模式，采用 MUI 风格的浮动标签输入框与左对齐表格表头。
- **多引擎搜索中心 & AI 直达**：支持最多 5 个可自定义搜索引擎切换（`Tab` 切换引擎、`Ctrl+Enter` 多引擎同时搜索、`/` 全局快捷键聚焦），输入关键词时下方实时展示最多 5 个引擎的聚合直达卡片以及站内模糊匹配结果，并支持一键直达 ChatGPT / Claude / Gemini / Perplexity。
- **4 种视图模式 & 表格行内编辑**：磁贴视图（Tile）、图标视图（Icon）、列表视图（List，支持双击或点击编辑按钮进行**行内对齐编辑**，以及移动端精简/滑动模式）、类视图（最多 4 列网格卡片，弹窗编辑）。
- **排序与手动拖拽**：支持手动拖拽排序（仅在手动排序模式下允许拖拽）、按名称 A-Z、按点击频率、按最近访问排序。
- **智能首页模块**：可自由开关的置顶区、最近访问、最常访问模块；支持分类平滑展开/收起。
- **氛围背景 & 启动场景**：内置 6 种透明毛玻璃氛围场景（极光、午夜、落日、深海、森系、纯净），支持纯搜索模式与启动页偏好记忆。
- **批量导入、JS 插件 & 在线云同步**：
  - 支持粘贴或上传 `.md`、`.csv`/`.tsv`、浏览器导出的书签 `.html` 及纯网址列表自动识别导入（可选描述与自动图标）。
  - 支持 **JavaScript 插件脚本导入**（自定义函数返回站点数组并预览导入）。
  - 支持 **JSON 本地导入导出与模板下载**。
  - 支持 **在线云同步**（自建服务器 REST GET/PUT JSON 与 WebDAV 网盘推送/拉取）。
- **内置在线小工具箱（按需加载）**：所有重型弹窗与工具箱均通过 `defineAsyncComponent` 按需懒加载，内置**网页录屏（WebM）**、**图片/数据格式转换（PNG/JPEG/WebP、JSON/Base64/URL）**、**语音转文字（Web Speech API）**。
- **操作撤销 & 双语支持**：编辑/删除/批量/同步拉取均支持一键撤销（Undo Toast），支持中英文实时切换。

## 本地运行

```bash
bun install
bun run dev
```

## 构建生产版本

```bash
bun run build
bun run preview
```

## 顶替浏览器新标签页（Chrome / Edge 扩展模式）

项目已内置 `public/manifest.json`（Manifest V3 `chrome_url_overrides.newtab`）：

1. 运行 `bun run build` 生成 `dist/` 目录。
2. 打开 `chrome://extensions` 或 `edge://extensions`，开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择本项目下的 `dist/` 目录即可将新标签页替换为 **Navi Daisy**。
