# 发布包内容清单（路径对应关系）

| 项目 | 内容 |
| --- | --- |
| 压缩包 | `dist/qihang-nav-1.3.0.zip` |
| 生成日期 | 2026-12-21 |
| 扩展版本 | 1.3.0（Manifest V3） |
| 包内根目录 | 扩展源码根目录（解压后可直接「加载已解压的扩展程序」） |
| 包内文件数 | 75（仅为文件，不含目录项） |
| 包大小 | 以 Release 下载页显示为准 |
| 开源协议 | MIT（`LICENSE`，随包分发） |

包内路径与工程路径**一一对应**（下表中的「工程路径」以工程根 `浏览器插件/` 为基准），因为打包时不带顶层文件夹。

## 1. 顶层与入口

| 包内路径 | 工程路径 | 作用 |
| --- | --- | --- |
| `manifest.json` | `manifest.json` | MV3 清单：接管新标签页、权限、后台脚本 |
| `README.md` | `README.md` | 面向使用者的说明：功能、安装、操作流程、FAQ |
| `LICENSE` | `LICENSE` | MIT 开源协议全文（分发时必须保留） |
| `src/newtab.html` | `src/newtab.html` | 页面骨架 + CSS/JS 加载顺序（唯一入口） |

## 2. 目录汇总

| 包内目录 | 工程路径 | 文件数 | 内容 |
| --- | --- | --- |
| `src/assets/` | `src/assets/` | 6 | `bg-forest.svg`、`bg-forest.webp`、`icon16/32/48/128.png` |
| `src/css/` | `src/css/` | 14 | base / background / rail / stage / grid / menu / modal / toast / drawer / folder / widgets / ai / bookmarks / responsive |
| `src/js/` | `src/js/` | 33 | 见下方分表 |
| `doc/` | `doc/` | 5 | ARCHITECTURE / AI-GUIDE / PROTOCOL / BACKUP-MANIFEST / UPGRADE |
| `server/` | `server/` | 9 | Go 源码和测试、`go.mod`、`go.sum`、`server.js`、`README.md` |
| `tools/` | `tools/` | 4 | `gen_assets.py`、`screenshot.js`、`smoke/cases.js`、`smoke/run.js` |

## 3. `src/js/` 明细

| 包内路径 | 作用 |
| --- | --- |
| `js/store.js` | 常量与数据层：搜索引擎、背景预设、默认数据、`normalizeData`、`store` 封装、工具函数 |
| `js/main.js` | 入口：`bindEvents` 汇总、全局快捷键、`init()` |
| `js/background.js` | Service Worker：点击工具栏图标打开新标签页 |
| `js/core/` | `icons.js`（内联 SVG）、`utils.js`（DOM/剪贴板/下载）、`state.js`（全局状态）、`data.js`（分组与持久化）、`media.js`（本地图片压缩）、`icon-cache.js`（图标本地缓存 IndexedDB） |
| `js/features/` | `preferences.js`、`rail.js`、`profiles.js`、`search.js`、`grid.js`、`folder.js`、`menu.js`、`modal.js`、`link-modal.js`、`settings-panel.js`、`backup.js`、`auto-backup.js`（定时备份）、`sync.js`、`bookmarks.js`、`bookmark-sync.js` |
| `js/widgets/` | `registry.js`（组件注册表）、`picker.js`（添加组件）、`clock.js`（时钟，占 2 格） |
| `js/widgets/ai/` | `index.js`（注册）、`store.js`（AI 数据层）、`api.js`（OpenAI 兼容请求）、`chat.js`（对话框）、`settings.js`（模型/提示词设置） |

模块划分与加载顺序见 [`ARCHITECTURE.md`](ARCHITECTURE.md)。

## 4. 未打入包的文件

| 工程路径 | 未打包原因 |
| --- | --- |
| `dist/` | 压缩包自身，避免递归打包；已由 `.gitignore` 忽略，仅作 Release 资产上传 |
| `AGENTS.md` | 仓库内 AI 协作约定，与扩展运行无关 |
| `doc/images/` | README 效果图，仅用于文档展示，打包时排除（`-x 'doc/images/*'`） |
| `server/data/` | 运行时数据（首次启动自动创建） |
| `.git/`、`__pycache__/`、`*.pyc` | 版本控制与本地缓存 |

## 5. 安装 / 使用对应关系

| 目标 | 需要的文件 |
| --- | --- |
| 在浏览器中安装扩展 | 解压整个包，用「加载已解压的扩展程序」指向解压后的根目录（含 `manifest.json`） |
| 只部署后端 | 在 `server/` 执行 `go run .`，原 Node.js 示例可用 `node server.js` 启动 |
| 对接自研后端 | 阅读 `doc/PROTOCOL.md`，按第 7 章实现接口即可与扩展互通 |
| 修改背景预设 | 图片放入 `src/assets/`，在 `src/js/store.js` 的 `THEMES` 数组加一项 |
| 重新生成图标/矢量背景 | `python tools/gen_assets.py` |
| 备份/迁移扩展数据 | 扩展内「设置 → 备份与恢复 → 导出备份」，得到 JSON，可在其他机器导入 |
| 导入到浏览器书签栏 | 扩展内空白处右键 →「同步书签」→「主页 → 书签」，或导出 JSON 备份后在新机器恢复 |

## 6. 打包方式复现

在仓库根目录对已提交的版本执行以下命令。服务端只收录指定文件，避免把本地的账号、令牌或部署配置打进压缩包。

```powershell
New-Item -ItemType Directory -Force dist | Out-Null
git archive --format=zip --output=dist/qihang-nav-1.3.0.zip HEAD -- manifest.json README.md LICENSE src ':(glob)doc/*.md' ':(glob)server/*.go' server/go.mod server/go.sum server/server.js server/README.md tools

Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path dist/qihang-nav-1.3.0.zip).Path)
try {
  @($z.Entries | Where-Object { $_.Name }).Count  # 75
  $z.Entries | Where-Object { $_.FullName -like 'server/*' } | Select-Object FullName
} finally {
  $z.Dispose()
}
```
