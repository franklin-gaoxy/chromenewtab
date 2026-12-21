# 启航导航 · 架构与代码地图

> 本文件是**唯一权威的代码地图**。任何结构性改动（新增/删除/重命名文件、调整加载顺序、改动数据模型或扩展点）都必须同步更新本文件。
> 只改实现细节、修 bug、调样式时无需更新。
> 若本文件与代码不一致，以代码为准，并顺手修正本文件。

扩展技术栈：原生 HTML / CSS / JavaScript，**无框架、无构建、无 npm 依赖**。可选的远程同步服务有 Go 和 Node.js 两种实现。
扩展入口由根目录 `manifest.json` 指向 `src/newtab.html`，页面用普通 `<script>` 按顺序加载，所有模块共享全局作用域（函数声明 + 少量 `const` 常量）。

---

## 1. 目录结构

```
浏览器插件/
├─ manifest.json              MV3 清单：newtab 指向 src/newtab.html，SW 指向 src/js/background.js
│                            权限：storage / favicon / bookmarks；optional_host_permissions 用于 AI 接口
├─ README.md                  面向使用者的说明：功能、安装、操作流程、权限、FAQ
├─ LICENSE                    MIT 开源协议（个人与商用均免费，分发须保留）
├─ AGENTS.md                  仓库内 AI 协作约定（指向 doc/）
├─ .github/workflows/         CI：推送 v* 标签发布正式版；推送 main/develop 更新分支快照包
├─ dist/                      本地打包产物 zip（不入版本控制，仅作 Release 资产；清单见 doc/BACKUP-MANIFEST.md）
├─ doc/                       文档（本文件、AI-GUIDE、协议、备份清单、升级指南）+ images/（README 效果图）
├─ server/                    QSP v1 同步服务端（两种实现任选其一）
│  ├─ README.md               启动方式、数据文件与接口
│  ├─ go.mod / go.sum         Go 模块与 scrypt 依赖
│  ├─ main.go                 启动、HTTP 路由、跨域与响应格式
│  ├─ auth.go                 注册、登录、限流与令牌签发
│  ├─ store.go                JSON 存储、会话校验与同步版本控制
│  ├─ payload.go              网站、文件夹、组件快照校验
│  ├─ main_test.go            接口与 Node.js 账号兼容性测试
│  └─ server.js               Node.js 示例实现（无依赖）
├─ tools/
│  ├─ gen_assets.py           生成图标与矢量背景，输出到 src/assets
│  ├─ screenshot.js           无头浏览器截取 README 效果图，输出到 doc/images
│  └─ smoke/                  页面冒烟测试：run.js（运行器）+ cases.js（用例）
└─ src/                       ★ 全部扩展源码
   ├─ newtab.html             页面骨架 + CSS/JS 加载顺序（唯一入口）
   ├─ assets/                 图标 icon16/32/48/128.png、背景 bg-forest.webp/svg
   ├─ css/
   │  ├─ base.css             变量、重置、滚动条
   │  ├─ background.css       背景图层（.bg / .bg-image / .bg-veil）
   │  ├─ rail.css             左侧分组栏与左下角用户切换面板
   │  ├─ stage.css            主舞台与搜索框
   │  ├─ grid.css             图标网格与磁贴（含拖拽指示线、时钟/组件磁贴基础）
   │  ├─ menu.css             右键 / 下拉菜单
   │  ├─ modal.css            通用弹窗、表单控件、switch、chip、mini-btn
   │  ├─ toast.css            轻提示
   │  ├─ drawer.css           右侧设置抽屉
   │  ├─ widgets.css          组件磁贴样式 + 添加组件弹窗
   │  ├─ ai.css               AI 对话弹窗（会话栏 / 消息 / 输入区 / 设置层）
   │  ├─ bookmarks.css        浏览器书签侧边栏（悬浮按钮 / 树 / 搜索 / 同步面板）
   │  ├─ folder.css           文件夹磁贴与固定尺寸面板（深色、列数跟随 perRow）
   │  └─ responsive.css       媒体查询断点（最后加载）
   └─ js/
      ├─ store.js             常量与数据层：搜索引擎、背景预设、默认数据、normalizeData、store 封装、工具函数（uid/esc/URL/favicon）
      ├─ background.js        Service Worker：点击工具栏图标打开新标签页
      ├─ main.js              入口：bindEvents 汇总、全局快捷键、init()
      ├─ core/
      │  ├─ i18n.js           界面文案字典（zh / en）：i18n()、applyI18n()、applyLanguage()
      │  ├─ icons.js          内联 SVG 常量 ICONS
      │  ├─ utils.js          $、toast、copyText、openUrl、downloadBlob
      │  ├─ state.js          全局可变状态：state / syncState / ui / dragState / editing
      │  ├─ data.js           groupById、currentGroup、totalItems、save（防抖持久化）、saveNow（立即持久化）
      │  ├─ media.js          本地图片读取与压缩（背景 / 图标）
      │  └─ icon-cache.js     站点图标本地缓存（IndexedDB：读写 / 预热 / objectURL）
      ├─ features/
      │  ├─ preferences.js    主题与布局：backgroundImageFor、applySettings、perRow、perPage、applyGridLayout（含 iconSize/labelSize 变量）
      │  ├─ rail.js           分组栏渲染、选择、重命名、新建
      │  ├─ profiles.js       本机用户目录、存储键、创建/切换/重命名/删除、标签页联动
      │  ├─ search.js         搜索分类、引擎切换、doSearch
      │  ├─ grid.js           可见列表、分页、磁贴、拖拽排序/合并落点、renderAll
      │  ├─ folder.js         文件夹：拖拽合并、磁贴预览、固定面板、面板内过滤、重命名/解散/删除
      │  ├─ menu.js           右键菜单、站点/分组增删、openCanvasMenu（右键入口）
      │  ├─ modal.js          openModal/closeModal/openSettingsPanel + 通用关闭绑定
      │  ├─ link-modal.js     站点编辑弹窗与表单校验
      │  ├─ settings-panel.js 设置抽屉内容构建（引擎/背景/行为/布局/同步/备份）与回显
      │  ├─ backup.js         JSON 导出导入（buildBackupPayload / exportData / importData）、浏览器书签导出（HTML 文件）
      │  ├─ auto-backup.js    定时备份：到点检测、全量导出、默认下载目录或自定义目录（File System Access）、按天清理
      │  ├─ sync.js           远程同步 QSP v1 + 协议文档链接
      │  ├─ bookmarks.js      书签侧边栏：悬浮按钮、书签树、模糊搜索、宽度拖拽
      │  └─ bookmark-sync.js  书签 ↔ 主页双向同步（导入 / 导出、两种遍历模式）
      └─ widgets/
         ├─ registry.js       ★ 组件注册表 WidgetRegistry + 组件磁贴工厂 + 上下文
         ├─ picker.js         添加组件弹窗、组件右键菜单、addWidget
         ├─ clock.js          时钟组件（占 2 格）
         └─ ai/
            ├─ index.js       注册 AI 组件、磁贴外观
            ├─ store.js       AI 数据层（模型/提示词/会话/开关）+ 持久化
            ├─ api.js         OpenAI 兼容请求、域名权限、消息组装
            ├─ chat.js        对话弹窗外壳、会话列表、消息渲染、发送
            └─ settings.js    弹窗内设置页：模型 CRUD / 提示词 CRUD / 通用
```

**加载顺序（`src/newtab.html` 必须与之一致）**
`core/i18n.js` → `store.js` → `core/*` → `features/*` → `widgets/registry.js` → `widgets/picker.js` → `widgets/clock.js` → `widgets/ai/*` → `main.js`。
`i18n.js` 必须最先加载：`store.js` 的 `suggestTitle()`、`normalizeItem()` 等会在 `init()` 里调用 `i18n()`。
features 内部：`bookmarks.js` 早于 `bookmark-sync.js`（后者复用前者的面板与 `bmLoadTree()`）；`folder.js` 紧跟在 `grid.js` 之后（`grid.js` 渲染时调用 `createFolderTile()` / `refreshOpenFolder()`，拖拽落点调用 `canMergeItems()` / `mergeItems()`）；`auto-backup.js` 跟在 `backup.js` 之后（复用 `buildBackupPayload()` 与 `downloadBlob()`）。
原因：`WidgetRegistry` 是 `const`，各组件文件在顶层立即调用 `register`，因此必须在 registry 之后；`main.js` 最后执行 `init()`。

---

## 2. 数据结构

### 2.0 本机用户

- `qihang-profiles-v1` 只存 `{ activeId, users: [{ id, name }] }`。没有目录时使用 `default` 并沿用全部旧存储，不复制数据。新用户以独立 ID 创建一个空分组，使用当前界面语言及默认设置。
- 本节所列导航、同步、AI 存储键和 IndexedDB 数据库名均经 `profileKey(base, id)` 解析。默认用户沿用原名，其他用户使用 `base:id`。新增持久数据时一并检查 `eraseProfileData()`。
- 导航页启动时固定 `pageProfileId`。切换时先保存待写入的导航与 AI 数据，再更新目录并重载页面。其他标签页监听 `chrome.storage.onChanged` 或 `storage`，重新聚焦时复核。延迟回调不能改用目录中新选中的 ID 写数据。
- 账号、令牌、同步版本及时间按用户存储。`withProfileLock()` 串行执行目录变更和同步任务。`withSyncProfile()` 核对当前用户和登录令牌，`checkSyncOwner()` 防止本机多个用户同时登录同一远程账号。QSP v1 仍按远程账号区分导航快照，用户目录不进入同步或备份。
- 只可删除非当前用户。删除本地存储和对应的图标缓存、备份目录句柄数据库，保留已导出文件和服务端数据。浏览器书签、权限与下载记录属于浏览器本身。

### 2.1 导航数据（`state`，存储 key `qihang-nav-v1`）

```js
state = {
  groups: [
    {
      id: 'g_xxx',
      name: '首页',
      items: [ /* Item 见下 */ ]
    }
  ],
  activeGroupId: 'g_xxx',
  settings: {
    lang: 'zh',            // 界面语言：zh | en（字典见 core/i18n.js）
    iconAutoFetch: false,  // 自动获取高清图标（默认关闭，只使用固定地址）
    iconCache: true,       // 站点图标缓存到本地 IndexedDB（默认开启，渲染直接读本地）
    iconCacheNetFirst: false, // 每次优先从网络源获取（失败回退本地缓存）
    engine: 'bing',        // bing | google | baidu | ddg
    cat: 'web',            // web | images | news | videos | maps
    theme: 'forest',       // 预设 key 或 'custom'
    customBg: '',          // 自定义背景（URL 或 dataURL）
    openInNewTab: true,     // 搜索结果和书签是否在新标签页打开
    siteOpenMode: 'tab',    // 网站图标打开方式：current | tab，旧数据沿用 openInNewTab
    showLabels: true,
    iconFrame: true,       // 图标是否使用统一底色 + 边框（false = 按原始形状铺满）
    iconSize: 60,          // 图标边长 px 40~88（默认 60，写进 body 的 --tile-icon-* 变量）
    labelSize: 12.5,       // 磁贴名称字号 px 10~18（默认 12.5，写进 --tile-name-size）
    perRow: 8,             // 每行图标数 3~8（默认 8）
    align: 'center',       // center | left | right
    bmWidth: 340,          // 书签侧边栏宽度（拖拽后写回）
    bmHandlePos: 'center', // 书签悬浮按钮位置：top | center | bottom
    expandedSections: [], // 设置抽屉里被展开的区块 key（data-section）；默认为空 = 全部折叠
    autoBackupEnabled: false,  // 定时备份开关
    autoBackupTime: '09:00',   // 每天执行时间 HH:MM
    autoBackupMode: 'default', // default（下载目录）| custom（自定义目录）
    autoBackupDirName: '',     // 自定义目录显示名
    autoBackupKeepDays: 7,     // 保留天数，0 = 永久
    autoBackupLastRun: ''      // 最近成功备份日期 YYYY-MM-DD
  }
}
```

> 自定义目录的 `FileSystemDirectoryHandle` 不存在 `settings` 里（不可序列化），而是放在 IndexedDB `qihang-auto-backup` 的 `handles` store，键 `backup-dir`。浏览器重启后 `queryPermission` 可能变回 `prompt`，此时需在设置里点「重新授权目录」。

`Item` 有三种形态，靠 `kind` 区分：

```js
// 网站
{ id, title, url, icon }
// 组件
{ id, kind: 'widget', widget: 'clock' | 'ai' | ..., title, config: {} }
// 文件夹（只允许一层，内部只能是网站，不允许嵌套）
{ id, kind: 'folder', title, items: [{ id, title, url, icon }] }
```

`normalizeData()`（store.js）负责旧数据兜底与非法数据过滤，**新增字段时必须在这里补默认值**。
条目归一化拆成了 `normalizeItem()`（三分支）与 `normalizeSite()`；文件夹内部的嵌套文件夹与组件会被丢弃，保证「一层」约束。

### 2.2 同步状态（`syncState`，存储 key `qihang-sync-v1`）

`{ server, token, username, userId, lastSyncAt, rev }`。

服务端使用 `server/data/users.json` 保存账号、会话和每个账号的最新快照。Go 与 Node.js 示例共用文件格式，同一数据目录只运行一个进程。Go 版按 `features/sync.js` 的 `buildSyncPayload()` 校验网站、组件和一层文件夹，保留载荷扩展字段。写入前在锁内检查 `baseRev`，写入和清空都会递增 `rev`。

### 2.3 AI 数据（`aiData`，存储 key `qihang-ai-v1`，独立存储）

> 备份里只有**配置元数据**（`models` / `activeModelId` / `prompts` / `options`，见第 3.9 节 `widgets.ai`），`conversations` / `activeConvId` 留在本机，导入时也不覆盖本机会话。

```js
aiData = {
  models: [{ id, name, base, model, key, temperature }], // temperature: 0~2 的数字，或 null = 不发送（用模型默认值）
  activeModelId: 'model_deepseek',
  prompts: [{ id, title, content }],
  conversations: [{
    id, title, modelId, updatedAt,
    messages: [{ role: 'user'|'assistant'|'system', content, at }]
  }],
  activeConvId: 'c_xxx',
  options: { webSearch: false, deepThink: false }
}
```

---

## 3. 关键链路

### 3.1 启动
`main.js init()` → `initProfiles()` → `store.get(profileKey(STORE_KEY))` → `normalizeData()` → 读取当前用户同步状态 → `applySettings()` → `buildSettingsPanel()` → `renderAll()` → `bindEvents()`。冒烟测试等待 `appReady` 完成后执行。

### 3.2 渲染
`renderAll()`（grid.js）= `applySettings()` + `renderSidebar()` + `renderEngines()` + `renderSearchEngine()` + `renderGrid()`。
`renderGrid()` 会先 `WidgetRegistry.cleanup()` 释放组件定时器，再按 `item.kind === 'widget'` 分派到 `createWidgetTile()` 或 `createTile()`。

**滚轮（`main.js` 的 `bindGlobalShortcuts`）** 分三级处理：
1. `.stage` 还能滚动 → 不拦截，交给原生滚动；
2. 已到顶 / 到底或内容不满一屏 → 翻页（`ui.page` 上下页）；
3. 没有页可翻 → 切换分组，首尾循环（最后一个 ↓ 回到第一个，第一个 ↑ 回到最后一个）；切换后向下置顶、向上置底，并用 420ms 锁避免连续触发。
搜索状态、侧边栏 / 弹窗 / 菜单内的滚动都不参与这套逻辑。

### 3.3 拖拽排序与合并
`attachTileDrag()`（grid.js）为网站 / 文件夹 / 组件磁贴共用；`dragState` 里带上被拖的 `item`。
落点由 `dropZone()` 计算：可合并时左 30% 为 `before`、右 30% 为 `after`、中间为 `merge`（`.drop-merge` 高亮）；组件不参与合并，退化为左右两半插入。
- 插入：`moveItem()` 修改 `items` 顺序后 `save() + renderAll()`。
- 合并：`mergeItems()`（folder.js），见 3.8。
拖到网格空白处由 `bindGridEvents()` 的 `#grid` drop 处理（追加到当前分组末尾）。

**分组栏** 的拖动分两种，靠 `railDragId` 区分：
- 拖动分组项本身（`renderSidebar` 里 `dragstart` 设置 `railDragId`）→ `moveGroup(fromId, toId, after)`：按落点在目标项上 / 下半区（`railDropAfter()`）插到前 / 后，直接重排 `state.groups`；`activeGroupId` 不变。拖动重命名输入框时不触发排序。
- 拖磁贴到分组栏 → 仍沿用 `dragState` 分支，把磁贴移动到该分组（`.drop-target` 高亮）。

### 3.4 组件
右键空白 → `openCanvasMenu()`（menu.js）→ `openWidgetPicker()`（picker.js）→ `addWidget(type)` 往当前分组 push 一个 `kind:'widget'` 的 Item → `renderAll()` → `createWidgetTile()`（registry.js）→ `def.mount(el, ctx)`。
组件点击 → `def.open(ctx)`；组件右键 → `openWidgetMenu()`。

### 3.5 AI 对话
点击 AI 磁贴 → `openAiChat()`（chat.js）→ `loadAiData()` → `aiEnsureConversation()` → `aiRenderAll()` → 用户发送 → `aiSendMessage()` → `aiChatCompletion()`（api.js，OpenAI 兼容 `/chat/completions`）→ 写回 `conversations` → `saveAiDataNow()`。
设置按钮切换 `.ai-shell.show-settings`，内容由 `aiRenderSettings(tab)`（settings.js）渲染。

请求参数：`temperature` 仅在模型配置为数字（0~2）时发送；配置为 `null`（设置页留空）时省略该字段。部分新模型（如 GPT-5 系列）只接受默认温度，传值会返回 400，此时 `aiChatCompletion()` 会识别错误消息里的 `temperature` 并去掉该参数自动重试一次（仅重试一次）。

### 3.6 书签侧边栏
`bindBookmarkEvents()`（bookmarks.js）在页面加载时创建右侧悬浮按钮 `.bm-handle` 与面板 `.bm-panel`。
点击悬浮按钮 → `openBookmarkPanel()` → `refreshBookmarkTree()`（`chrome.bookmarks.getTree()`）→ `renderBookmarkTree()`。
搜索输入 → 90ms 防抖 → `bmCollectMatches()` 扁平结果（先连续包含、再按序字符匹配）。
拖拽面板左缘 `.bm-resizer` → 实时改宽度 → 松手写回 `state.settings.bmWidth`。
悬浮按钮在屏幕高度的位置由 `settings.bmHandlePos`（`top` / `center` / `bottom`）决定：`applySettings()` 把它写到 `body[data-bm-pos]`，`bookmarks.css` 对应 16.67% / 50% / 83.33%（整屏三等份）。
关闭：X 按钮 / `Esc`（main.js 的快捷键链）/ 再次点击悬浮按钮 / 点击面板以外的任意位置（`bindBookmarkEvents()` 里的 document `pointerdown`，已排除 `.bm-panel` 与 `.bm-handle`，所以面板内操作和按钮切换都不会误收起）。

### 3.7 书签 ↔ 主页同步
入口：空白处右键 → 「同步书签」→ `openBookmarkSync()` → `openBookmarkPanel(true)` → `showBookmarkSync()` → `renderBookmarkSync()` → `renderBookmarkSyncBody()`。

- **主页 → 书签**（`doSyncGroupsToBookmarks`）：
  遍历 `state.groups`，在所选目录下 `bmEnsureFolder()` 找/建同名文件夹，再用内部 `writeSites()` 逐个 `chrome.bookmarks.create()` 写入网站；分组里的文件夹再 `bmEnsureFolder()` 建一层同名子文件夹后写入（只一层），按 url 去重，组件（无 url）跳过。
- **书签 → 主页**（`doSyncBookmarksToGroup`）：
  先取源目录直接子项：书签直接进分组；`keepFolders` 为真时，每个一级子目录生成一个主页文件夹，`bmCollectUrls()` 递归摊平该子目录下的全部书签并放进去（更深层级不再产生新文件夹）。导入前用 `normalizeUrl` 过滤非网页地址，按 url 与分组现有项（`collectGroupUrls()`）去重；同名文件夹已存在则并入。写入后 `save() + renderAll()`。

两种模式由面板内单选决定：`keep`（保留一级目录，默认）/ `flat`（仅当前目录）。

### 3.8 文件夹（只一层）
- 入口：磁贴拖到另一个磁贴中间 → `mergeItems(fromGroupId, fromId, toGroupId, toId)`（folder.js）。
  - 目标是文件夹 → 把源摊平后的站点追加进去；
  - 目标是站点 → 在目标位置新建 `kind:'folder'`，包含两者（文件夹标题沿用源的）。
  - 源 / 目标是组件时不合并；跨分组同样适用（先摘除源，再按 id 重新定位目标，避免同组下标错位）。
- 渲染：`renderGrid()` 按 `item.kind` 分派，文件夹走 `createFolderTile()` → `fillFolderPreview()` 画 2×2 预览（超过 4 个时第 4 格显示 `+n`）。
- 面板：点击文件夹 → `openFolder(groupId, folder)` → `$('folderMask')`（flex 居中）+ `$('folderPanel')`（`css/folder.css`：深色不透明 `#18211d`、固定 `height: min(70vh, 480px)`、宽度 `--folder-cols * 112px - 8px`）。`renderGrid()` 结尾调用 `refreshOpenFolder()` 同步数据变化。关闭走 `closeFolder()`（遮罩 / X / `Esc`）。
- 列数与过滤：`folderColumns()` = `perRow()`（窗口过窄时按 96px 最小列宽收缩），结果写进 `--folder-cols`；面板内的 `.folder-filter-input` 输入时走 `refreshFolderGrid()` 只重建网格（输入框不失焦），`folderHit()` 做「连续包含 → 按字符顺序」模糊匹配，无结果时显示 `.folder-empty-tip`。
- 管理：`openFolderMenu()`（打开 / 重命名 / 解散 / 删除）、`openFolderItemMenu()`（打开 / 在新标签页打开 / 在新窗口打开 / 复制 / 编辑 / 移出 / 删除）；`dissolveFolder()` 把站点按原顺序放回分组。
- 定位工具：`findItemEntry()`（data.js，会进一层文件夹）、`collectGroupUrls()`（含文件夹内网址）、`groupOfFolder()` / `findFolder()`（folder.js）。
- 数据约束：文件夹里只能是网站（`normalizeItem()` 丢弃嵌套文件夹与组件），因此不存在多层结构。
- 命名：新建默认叫「文件夹」，同分组内重名时自动加序号（`uniqueFolderTitle()` → 文件夹 / 文件夹 2 / 文件夹 3）。
- 大文件夹：面板尺寸固定，由 `.folder-grid` 自身滚动（`flex: 1; min-height: 0`）。`renderFolderPanel()` 重绘前后保留 `scrollTop`，删改一项不会跳回顶部；`main.js` 的滚轮拦截已排除 `.folder-mask`，面板内滚动不会穿透成翻页 / 切分组。

### 3.9 定时备份
入口：设置 → 备份与恢复 → 定时备份（`auto-backup.js`）。

只有当前用户检查到期。下文文件名为默认用户的格式，其他用户通过 `profileFilePrefix()` 在日期前插入稳定的用户 ID，改名后不变。两个目录模式都只清理 `autoBackupMatch()` 匹配到的本用户文件。手动导出的 JSON 与书签 HTML 同样区分用户。

- 到期判断：`autoBackupDue(now)` —— 未启用直接 false；`now` 早于当天 `autoBackupTime` 返回 false；`settings.autoBackupLastRun` 已是当天则返回 false（当天最多补一次）。
- 触发时机：`initAutoBackup()`（`main.js` 的 `init()` 末尾）先查一次，之后每 60 秒 `checkAutoBackup()` 一次，窗口 `focus` 时再查一次。**不依赖 `chrome.alarms`，页面没打开就不备份，下次打开补做。**
- 执行：`runAutoBackup(manual)` 先 `await ensureWidgetMetaReady()`，再用 `buildBackupPayload()` 生成与「导出备份」完全一致的全量 JSON（`groups` + `activeGroupId` + `settings` + `widgets` 组件配置元数据）：
  - `default` 模式 → `chrome.downloads.download()` 写 `下载目录/qihang-backup/qihang-nav-YYYY-MM-DD.json`（`conflictAction: 'overwrite'`，同日重复备份只保留一份），随后 `autoBackupCleanupDownloads()` 用 `downloads.search({})` 过滤 `qihang-backup/` 下的备份，超期项 `removeFile()` 删磁盘文件再 `erase()` 清记录（依赖下载记录存在，用户手动清过记录则不处理）
  - `custom` 模式 → 从 IndexedDB 取目录句柄 → `queryPermission('readwrite')` 必须为 `granted` → `getFileHandle(name, { create: true })` + `createWritable()` 写入 → `autoBackupCleanup()` 按 `autoBackupKeepDays` 遍历 `handle.values()` 删除过期文件（`keepDays <= 0` 不删）
- 默认模式下的 `chrome.downloads` 相关能力需要 `manifest.json` 的 `downloads` 权限；「打开下载目录」走 `downloads.showDefaultFolder()`，仅默认模式显示，自定义模式改为显示「重新授权目录」。
- 恢复：不新增路径，直接用同一区块的「导入备份」读取该 JSON（`importData()` → `normalizeData()` → `applyWidgetMetaPayload(parsed.widgets)`）。旧备份没有 `widgets` 字段时直接跳过，不影响导入。
- 失败处理：非手动触发只更新 `#autoBackupStatus` 文本，不打扰；手动触发额外 `toast()`。权限失效时提示点「重新授权目录」（`autoBackupPickDir()` 重新走 `showDirectoryPicker`）。

### 3.10 站点图标
- 打开方式：设置 → 行为 → 网站图标打开方式。主页磁贴和文件夹内的站点点击后走 `openSiteUrl()`，按 `settings.siteOpenMode` 在当前标签页或新标签页打开。两处站点右键菜单共用 `siteOpenMenuItems()`，其中「打开」遵循设置，「在新标签页打开」与「在新窗口打开」只覆盖本次操作。扩展内的新窗口由 `chrome.windows.create()` 创建。
- 本地缓存（`settings.iconCache`，默认开启）：`core/icon-cache.js` 用 IndexedDB（库 `qihang-icon-cache`，store `icons`）按**域名**存图标 Blob。渲染时 `iconCacheLoad()` 每次都真的读一次本地（不保留「已读站点」这类内存缓存，页面内存里只有 Blob 的 objectURL 复用，避免反复创建地址）；命中直接用 `blob:` 地址，未命中回退 `faviconUrl()` 并顺手 `iconCacheWarm()` 写回。写入来源只有浏览器本地图标 `_favicon`（扩展同源，不需要站点权限）与「优先网络」探测到的地址；`fetch` 失败 / 超时（6s）/ 非 `image/*` / 超过 512KB 一律静默跳过，因此**不会出现任何授权弹窗**。
- 优先网络（`settings.iconCacheNetFirst`，默认关闭，仅缓存开启时可用）：先本地兜底上屏，再对**本次会话未探测过**的站点调一次 `resolveIcon()`（与「自动获取」共用 `iconAutoTried` 标记）；成功显示网络图并 `iconCacheWarm(url, src, true)` 覆盖缓存，失败或超时保持本地缓存。两个开关切换时都会 `iconAutoTried.clear()` + `renderAll()`；打开缓存开关时额外调用 `iconCachePrefetch()`（串行补齐分组与文件夹内未缓存的站点）。
- 缓存关闭时完全走下面的固定地址路径，读写都停；已缓存的 Blob 不删除，只是不再读取，切换开关也不会让已显示的图标消失。
- 渲染（固定地址）：`paintIcon()`（grid.js）优先 `item.icon`（用户手动选过 / 「自动获取」写入的固定地址），否则固定用 `faviconUrl(url, 128)`（扩展内为 `chrome-extension://…/_favicon/?pageUrl=…&size=128`，非扩展环境走 DuckDuckGo 固定地址）；两者都失败才显示「纯色底 + 首字」。**默认不做任何探测、不换源**——已设置的图标不会自己变，也不额外依赖第三方网络。仅当设置「自动获取高清图标」（`settings.iconAutoFetch`，默认 `false`）打开时，才为 `item.icon` 为空的站点探测一次，并把结果**写回 `item.icon` 固化**（`iconAutoTried` 保证本会话每个磁贴只试一次，失败保持本地图标）；已设置的地址永不覆盖，之后关闭开关，已固化的地址继续生效。文件夹面板（`buildFolderGrid()`）复用同一函数。
- 候选：`iconCandidateList(url)`（store.js）按「高清优先」给出 15~16 个来源 —— `favicon.im`（主域 → 根域）、站点自带 `apple-touch-icon.png` / `apple-touch-icon-precomposed.png` / `favicon-32x32.png` / `favicon.png` / `favicon.ico`、`icon.horse`、Clearbit logo、Google `s2?sz=256` / `sz=64`、DuckDuckGo、Chrome `_favicon`；子域站点靠 `rootDomainOf()` 回退根域（`xxx.feishu.cn` → `feishu.cn`）。弹窗「在线图标」最多渲染 14 个，加载失败或占位图的方块由 `onerror` 自动移除。
- 主动探测（仅手动）：编辑弹窗点「自动获取」时调 `resolveIcon()` —— **并发**请求候选前 8 个（每张 `ICON_TIMEOUT` = 5s 超时），按 `naturalWidth` 取最优（≥96px 优先、其次 ≥48px、再退回第一个可用），结果写进 `#fIcon` 随站点保存成固定地址；`_favicon` 这类不能固化的地址被 `isInternalFaviconUrl()` 过滤。`isPlaceholderIcon()` 丢弃 1x1 像素与 `favicon.im` 的「灰底字母」占位 SVG（150×150）。
- 节点复用：`iconImgPool`（src → `HTMLImageElement[]`，上限 400）保存已加载过的 `<img>`。`showImage()` 优先取「同一 src 且当前不在页面上」的节点，只 `appendChild` 不重设 `src`，因此**切换分组重建磁贴时不会重新发请求、不会重新解码**；加载 `error` 的节点经 `dropIconImg()` 出池，避免复用到死图。
- 圆角：`.tile-icon img` / `.f-item-icon img` 统一 `border-radius: 22%`，方形 favicon 也会被修成圆角；`body[data-icon-frame='off']` 时只去掉底板 / 边框 / 投影并放大到 `--tile-icon-size`。
- 弹窗候选：`renderIconCandidates()`（link-modal.js）取候选前 14 个渲染成 `.icon-candidate` 方块，`onerror` 与小于 8px 的占位图自动移除，点击写入 `#fIcon` 固定下来；`updateIconPreview()` 只展示「即将保存的固定地址」（`#fIcon` 或 `faviconUrl`），不触发探测。
- 输入期间不请求图标：`#fUrl` / `#fTitle` 的 `input` 只调 `setPreviewLetter()`（本地首字，零请求，且已有自定义图标时直接返回）；停手 **1200ms**（`scheduleIdleIconWork()`）或 `#fUrl` 失焦时，才由 `refreshIconForUrl()` 取一次预览与候选。**已选文字图标 / 地址 / 上传图时只跳过预览更新，候选仍会拉取**（供改选），不会把已选内容刷新掉。`#fIcon` 输入用 700ms 防抖（`scheduleIconPreview()`）。`hostLooksReady()` 要求 host 含 `.`（或 `localhost`），半截地址不取图。
- 文字图标（用户自选）：编辑弹窗「文字图标」按钮展开 `#letterIconPanel`，输入 1~6 个字后由 `letterIconDataUrl(text, color)`（store.js）生成 SVG data URL —— 1~3 字单行、4 字 2+2、5 字 3+2、6 字 3+3，字号按最长行保守取值不出界；底色可选 8 个预设色块或直接填色号（`normalizeHexColor()` 归一化 `#abc` / `#aabbcc`）；不选时**首次随机固定一个预设色**（`letterIconBg` 一旦有值就不再随文字变化），「换色」才重新随机色相。生成结果只存 `letterIconValue` 变量（不往输入框里塞长地址），保存时写进 `item.icon`；再次编辑由 `letterIconSource()` 反解文字与底色回显，点「自动获取」清空恢复自动。
- 文字图标显示：`item.icon` 是 `data:image/svg+xml` 时 `paintIcon()` 给容器加 `letter-tile`，图片按 `--tile-icon-size * 0.86` 铺开（`grid.css` / `folder.css`），多行小字才看得清；关闭统一底色时仍按底板满铺。
- 刷新时机：URL 输入后 420ms 防抖（`scheduleIconCandidates()`）；打开弹窗立即渲染一次；`#fIcon` 变化只调 `syncCandidateActive()` 切选中态，不重建节点。
- 保存：只有用户手动点选候选才会写进 `item.icon`；没选就存空字符串走自动获取，站点换 logo 能自动跟上。`isInternalFaviconUrl()` 用于剔除 Chrome `_favicon` 地址（换扩展 ID / 换浏览器就失效），不会因此产生脏数据。
- 失败处理：`item.icon` 加载失败只显示「纯色底 + 首字」占位，不自动换源、不改数据，等用户自己在编辑弹窗里调整。

### 3.11 界面语言（i18n）
- 字典：`core/i18n.js` 的 `I18N.zh` / `I18N.en`，键按命名空间分组（`app.*` / `rail.*` / `search.*` / `menu.*` / `folder.*` / `link.*` / `common.*` / `settings.*` / `bm.*` / `widget.*` / `ai.*` / `sync.*` / `theme.*`）。
- 取文案：`i18n('key', { n: 3 })`，`{n}` 占位；缺键先回退中文，再回退 key 本身。`i18nHas(key)` 判断是否存在，`i18nAll(key)` 取所有语言版本（用于识别历史数据里的默认标题）。
- 静态 HTML：`data-i18n`（文本）、`data-i18n-html`（富文本）、`data-i18n-ph`（placeholder）、`data-i18n-title`（title）、`data-i18n-aria`（aria-label）；`applyI18n(root)` 统一填充，只替换文本节点，所以 `h3` 上的折叠箭头不会被清掉。
- JS 动态内容：菜单、toast、确认框直接调用 `i18n()`；持久存在的动态外壳（AI 弹窗 `ensureAiShell`、组件选择器 `ensureWidgetPicker`、书签面板 `ensureBookmarkPanel`）在 `innerHTML` 里写 `data-i18n*`，创建后调用一次 `applyI18n(scope)`。
- 偏好与启动：语言存在 `settings.lang`；`init()` 先 `setLang()` 再 `normalizeData()`，然后 `applyLanguage(state.settings.lang)` 铺一遍静态文案。
- 切换：`changeUiLanguage(lang)`（`features/settings-panel.js`）→ `applyLanguage()` + `save()` + `syncSettingsUI()` + `renderAll()`，若 AI 弹窗 / 书签面板已加载则重新渲染其动态内容。

---

## 4. 扩展点

### 4.1 新增一个组件（最常见）

1. 在 `src/js/widgets/` 下新建文件（复杂组件建子目录）。
2. 注册：

```js
WidgetRegistry.register({
  type: 'weather',            // 唯一，写进 item.widget
  name: '天气',
  desc: '一句话说明',
  icon: '<svg viewBox="0 0 24 24">…</svg>',
  span: 1,                    // 占几列，时钟为 2
  mount(el, ctx) {
    // ctx: { item, groupId, save, refresh, onDispose }
    // 定时器/监听必须用 ctx.onDispose(() => ...) 释放
  },
  open(ctx) { /* 可选：点击行为 */ }
});
```

3. 在 `src/newtab.html` 的组件脚本区按顺序加 `<script>`（registry.js 之后、main.js 之前）。
4. 样式写到 `src/css/widgets.css`（或新建 css 并在 newtab.html 引入）。
5. 更新本文件第 1 节目录树与 4.1 说明。

**可选：让组件配置进备份** —— 在组件自己的文件里调用 `registerWidgetMeta(type, hooks)`（`features/backup.js` 提供）：

```js
registerWidgetMeta('weather', {
  load() { return loadWeatherData(); },  // 导出前先读进内存（可异步）
  export() { return { city, unit }; },   // 写进备份 JSON 的 widgets.weather
  async import(meta) { /* 写回组件自己的存储 */ }
});
```

`buildBackupPayload()` 会调用所有 `export()`，结果放进 `payload.widgets[type]`；`importData()` 在恢复导航数据后调用对应 `import(meta)`。**不要往这里放会话 / 日志这类运行时数据**（AI 组件只导出模型、提示词与开关）。单个组件抛错只跳过它自己，不影响整份备份。

**禁止**在 `grid.js` / `picker.js` 里为具体组件写 `if (type === ...)` 分支。

### 4.2 新增设置项

同时改 4 处，缺一不可：
1. `src/js/store.js` 的 `DEFAULT_SETTINGS`
2. `src/newtab.html` 设置抽屉里对应的 `setting-block`
3. `src/js/features/settings-panel.js`：`buildSettingsPanel()`（绑定）+ `syncSettingsUI()`（回显）
4. `src/js/features/preferences.js` 的 `applySettings()`（如需即时生效）

> 若字段属于自带 UI 的独立模块（如 `auto-backup.js`），绑定与回显写在模块内（`bindAutoBackupEvents()` / `syncAutoBackupUI()`），再分别在 `main.js` 的 `bindEvents()` 与 `settings-panel.js` 的 `syncSettingsUI()` 里挂一行。

### 4.3 新增右键菜单项
`src/js/features/menu.js` 的 `openCanvasMenu()`（空白处）或 `openItemMenu()` / `openGroupMenu()`。
站点菜单中共有的打开操作由 `siteOpenMenuItems()` 提供，主页和文件夹内的站点菜单都调用它。

### 4.4 新增全局快捷键
`src/js/main.js` 的 `bindGlobalShortcuts()`。

### 4.5 新增样式
放到语义对应的 `src/css/*.css`；确需新文件时，在 `src/newtab.html` 按“基础 → 组件 → 响应式最后”的顺序引入。

### 4.6 新增界面文案 / 语言
1. 新增文案：只在 `src/js/core/i18n.js` 的 `zh` 与 `en` 两个字典里各加一条同名 key；HTML 用 `data-i18n*` 引用，JS 用 `i18n('key')`。
2. 静态节点记得加属性：`data-i18n` / `data-i18n-html` / `data-i18n-ph` / `data-i18n-title` / `data-i18n-aria`，否则切换语言时不会更新。
3. JS 生成的按钮/开关若要跟随语言：设 `btn.dataset.i18n = 'key'`（或 `dataset.i18nTitle`）再写初始 `textContent`。
4. 新增语言：给 `I18N` 加一列，并在 `buildSettingsPanel()` 的语言 chips 里加一项；`setLang()` 里的归一化也要放行新语言码。
5. 属于结构性改动，需同步本文件第 1 节与 3.11。

### 4.7 调整书签同步行为
- 读取书签、文件夹下拉：`src/js/features/bookmarks.js`（`bmLoadTree` / `bmFolderOptions`）
- 两个方向的同步与遍历模式：`src/js/features/bookmark-sync.js`（`doSyncGroupsToBookmarks` / `doSyncBookmarksToGroup` / `bmCollectUrls`）
- 入口：`src/js/features/menu.js` 的「同步书签」+ `openBookmarkPanel(true)`

注意事项：`chrome.bookmarks` 只在扩展环境可用，非扩展会自动提示；`manifest.json` 的 `permissions` 必须保留 `bookmarks`，否则面板与同步都不可用。
层级约定是「书签目录 ↔ 主页文件夹只对应一层」：改这里要同时看 3.8 与第 5 节，别把 `bmCollectUrls()` 的摊平逻辑改成新建多层文件夹（数据模型不支持嵌套）。

---

## 5. 连带修改清单（改数据结构必看）

改动 `Item` 或 `state` 结构时，以下位置需要一起检查：

| 位置 | 作用 |
| --- | --- |
| `store.js` `normalizeItem()` / `normalizeSite()` / `normalizeData()` | 旧数据兜底、字段过滤、默认值、文件夹一层约束 |
| `store.js` `defaultData()` | 首次安装的默认数据 |
| `features/sync.js` `buildSyncPayload()` | 上传字段白名单（漏了会被同步丢弃） |
| `features/sync.js` `mergeGroups()` | 合并时的字段重建规则 |
| `features/backup.js` `buildBackupPayload()` | 手动导出与定时备份共用的全量载荷，改备份字段只改这里 |
| `features/backup.js` `buildBookmarksHtml()` | 导出书签 HTML 的层级（分组 / 文件夹各一层） |
| `features/grid.js` `createTile()` / `createWidgetTile()` / `createFolderTile()` | 渲染与交互 |
| `features/grid.js` `visibleList()` | 搜索匹配字段（文件夹内的站点也参与匹配） |
| `features/folder.js` | 合并规则、面板、右键菜单、文件夹增删 |
| `features/link-modal.js` `saveLink()` | 在文件夹内新增 / 修改站点 |
| `features/bookmark-sync.js` 导入 / 导出 | 书签与 Item 的字段映射（组件无 url，写入时跳过；目录只对应一层文件夹） |

新增设置字段时，同样检查 `normalizeData` 的 `settings` 合并与 `syncSettingsUI`。

### 5.1 Item 字段消费点索引

> 用途：改 Item 时**先查这张表定位，不要整库通读**。每行是「谁会因为这次改动出问题」。
> 「新增 kind」列标 ★ 的是必须改的分派点，其余是字段读写点。

| 位置（文件:函数） | 读写的字段 | 新增 kind 时要做什么 |
| --- | --- | --- |
| `store.js` `normalizeItem()` | 全部字段、`kind` 分支 | ★ 加分支，并决定非法数据怎么丢弃 |
| `store.js` `normalizeSite()` | `id/title/url/icon` | 一般不用改 |
| `store.js` `defaultData()` | 首次安装的默认条目 | 一般不用改 |
| `core/data.js` `totalItems()` | 全部 `items`（文件夹额外算内部站点） | 决定计数口径 |
| `core/data.js` `findItemEntry()` | `id`，会进文件夹一层 | ★ 新 kind 若是容器，要在这里展开 |
| `core/data.js` `collectGroupUrls()` | `url`（含文件夹内） | ★ 容器类型要遍历内部 |
| `features/rail.js` `renderSidebar()` | `g.items.length` | 只影响「N 个站点」数字 |
| `features/grid.js` `renderGrid()` | `kind` 分派磁贴工厂 | ★ 加一路渲染 |
| `features/grid.js` `visibleList()` | `title/url`（文件夹内站点也匹配） | ★ 容器要参与搜索展开 |
| `features/grid.js` `paintIcon()` | `icon/url/title` | 图标尺寸与回退逻辑在这里（见 3.10） |
| `features/grid.js` `createTile()` | `url`→打开、`title` | 站点专用 |
| `features/grid.js` `attachTileDrag()` / `dropZone()` | `kind/id`（合并判定） | ★ 决定新类型能否合并 / 拖拽 |
| `features/folder.js` `canMergeItems()` | `kind` | ★ 组件在此被排除 |
| `features/folder.js` `mergeItems()` / `folderSitesOf()` | `kind/items` | ★ 合并时怎么摊平 |
| `features/folder.js` `createFolderTile()` / `fillFolderPreview()` | `title/items[].icon` | 文件夹专用 |
| `features/folder.js` `buildFolderGrid()` / `openFolderItemMenu()` | `url/title` | 文件夹内只能是站点 |
| `features/menu.js` 右键分派（`bindMenuEvents`） | `kind` | ★ 加一路菜单 |
| `features/menu.js` `openItemMenu()` / `removeItem()` | `url`；删除走 `findItemEntry` | 一般不用改 |
| `features/menu.js` `openGroupMenu()` 清空分组 | `g.items` | 容器会被整体丢弃 |
| `features/link-modal.js` `saveLink()` | `title/url/icon`，`folderId` | ★ 容器内的增改入口 |
| `features/backup.js` `exportData()` / `importData()` | 直接序列化 + `normalizeData` | 一般不用改 |
| `features/backup.js` `buildBookmarksHtml()` | `title/url`，文件夹→一层子目录 | ★ 容器要映射成目录 |
| `features/sync.js` `buildSyncPayload()` | 字段白名单 | ★ 漏字段会被同步丢弃 |
| `features/sync.js` `mergeGroups()` | 字段重建规则 | ★ 同上 |
| `features/bookmark-sync.js` `doSyncGroupsToBookmarks()` | `url`；`kind:'folder'`→子目录 | ★ 容器→目录 |
| `features/bookmark-sync.js` `doSyncBookmarksToGroup()` | 生成文件夹（只一层） | ★ 目录→容器 |
| `features/bookmark-sync.js` `bmCollectUrls()` | `url` | 只读，一般不用改 |
| `widgets/picker.js` `addWidget()` | push 一个 `kind:'widget'` | 组件入口，一般不用改 |

---

## 6. 编码约定

- 不使用框架、构建工具、npm 依赖、ES Module；保持普通 `<script>` + 全局函数。
- 全局函数用动词开头（`renderX` / `bindX` / `openX` / `applyX`），工具函数用短名（`esc` / `uid` / `$`）。
- 事件绑定统一放在各模块的 `bindXxxEvents()`，由 `main.js` 的 `bindEvents()` 汇总调用。
- DOM 文本一律用 `textContent` 或 `esc()`，避免把用户数据拼进 `innerHTML`。
- 文案与注释使用中文，缩进 2 空格，字符串优先单引号。
- 持久化统一走 `store`（扩展用 `chrome.storage.local`，非扩展回退 `localStorage`）；写数据用防抖 `save()` / `saveAiData()`，需要立即落盘时用 `saveNow()` / `saveAiDataNow()`。

---

## 7. 验证方式（改完必跑）

```powershell
# 1) 语法检查
Get-ChildItem -Recurse src\js -Filter *.js | ForEach-Object { node --check $_.FullName }

# 2) IDE 诊断（在编辑器里对 src 执行 read_lints）

# 3) 冒烟测试（退出码非 0 即失败）
# 含新用户空白首页、存储隔离、重复远程账号拦截与备份清理范围
node tools/smoke/run.js

# 4) Go 服务端（在仓库根目录运行）
go -C server test ./...
go -C server vet ./...
```

`tools/smoke/run.js` 会读 `src/newtab.html`，把 `tools/smoke/cases.js` 内联成 `src/__smoke.html`，用无头 Chrome/Edge 跑一遍并解析 `document.title`，最后删除临时文件（浏览器路径可用环境变量 `CHROME_PATH` 指定）。

**新增用例**：只改 `tools/smoke/cases.js`，在对应分组里追加 `ok('名字', 断言, 失败细节)`；用例只能调用页面已有的全局函数。覆盖范围：文件夹合并 / 磁贴 / 面板（尺寸、列数、居中、滚轮不穿透、过滤）、备份往返、一层约束、同步字段白名单与合并、书签 HTML 层级、书签双向同步（内部伪造 `chrome.bookmarks`，不需要真扩展环境）、设置区块折叠、网站图标打开方式（默认值、旧设置兼容、设置回显和菜单覆盖）、界面语言（切换生效 / DOM 填充 / 缺键回退）、图标节点复用与高清图标开关（默认关闭 / 关闭不写数据 / 开启不报错）、图标候选数量与「输入网址不拉图 / 不覆盖已选图标 / 已选文字图标仍拉候选」、图标本地缓存开关默认值与二级开关联动、备份载荷含组件配置元数据且不含会话、定时备份到期判断（到点 / 当天只补一次 / 未到点 / 未启用）。

---

## 8. 文档清单

| 文件 | 内容 |
| --- | --- |
| `README.md` | 面向使用者：功能、安装、操作流程、权限、开发验证、FAQ、开源协议 |
| `LICENSE` | MIT 协议全文，分发（含发布包）时必须保留 |
| `doc/ARCHITECTURE.md` | 本文件：目录、数据模型、链路、扩展点、验证方式 |
| `doc/AI-GUIDE.md` | 给 AI / 新协作者的提示词与工作流程 |
| `doc/PROTOCOL.md` | QSP v1 同步协议规范（服务端对接依据） |
| `doc/BACKUP-MANIFEST.md` | 备份包内容与工程路径对应关系 |
| `doc/UPGRADE.md` | 版本升级与数据保留方案：存储位置、迁移机制、1.0.0 → 1.1.x 步骤、回滚、丢数据风险 |

---

## 9. 发布流程

由 `.github/workflows/release.yml` 驱动，不再手工打包上传：

| 触发 | Release tag | 资产 | 行为 |
| --- | --- | --- | --- |
| 推送 `v*` 标签 | 与标签同名（如 `v1.1.1`） | `qihang-nav-1.1.1.zip` | 先校验标签与 `manifest.json` 的 `version` 一致，再创建 Release；已存在则覆盖同名资产 |
| 推送 `main` | `main-latest` | `qihang-nav-main.zip` | 每次覆盖资产并更新说明，`<branch>-latest` 标签同步移动到最新提交 |
| 推送 `develop` | `develop-latest` | `qihang-nav-develop.zip` | 同上，并标记为 pre-release |

打包范围为 `manifest.json README.md LICENSE src doc tools` 和服务端白名单（`server/*.go`、`go.mod`、`go.sum`、`server.js`、`README.md`）。排除 `doc/images/`、`dist/`、`__pycache__`、`*.pyc`、`*.log`、`.DS_Store`，条目名统一用 `/`。数据库和部署配置不进入正式版或分支快照。

`dist/` 不入版本控制，仅本地需要时手工打包（写法见 `doc/BACKUP-MANIFEST.md`）。升级与数据保留见 [`UPGRADE.md`](UPGRADE.md)。
