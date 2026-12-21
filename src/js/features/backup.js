/* 备份导出 / 导入（JSON 与浏览器书签） */

/* ---------------- 组件元数据（不含会话等运行时数据） ---------------- */

/* 组件把自己的「可备份配置」注册进来：load() 先把数据读进内存，export() 返回要写进备份的对象，
   import(meta) 负责写回。组件文件在 backup.js 之后加载，注册发生在页面初始化阶段。 */
const widgetMetaHooks = {};

function registerWidgetMeta(type, hooks) {
  if (!type || !hooks) return;
  widgetMetaHooks[type] = hooks;
}

/* 导出前让各组件先准备数据（例如从独立存储读出模型与提示词） */
function ensureWidgetMetaReady() {
  const jobs = Object.keys(widgetMetaHooks).map((type) => {
    const hooks = widgetMetaHooks[type];
    if (!hooks || typeof hooks.load !== 'function') return null;
    return Promise.resolve()
      .then(() => hooks.load())
      .catch(() => null);
  });
  return Promise.all(jobs);
}

function buildWidgetMetaPayload() {
  const out = {};
  Object.keys(widgetMetaHooks).forEach((type) => {
    const hooks = widgetMetaHooks[type];
    if (!hooks || typeof hooks.export !== 'function') return;
    try {
      const meta = hooks.export();
      if (meta && typeof meta === 'object' && Object.keys(meta).length) out[type] = meta;
    } catch (e) {
      /* 单个组件导出失败不影响整份备份 */
    }
  });
  return out;
}

async function applyWidgetMetaPayload(meta) {
  if (!meta || typeof meta !== 'object') return;
  for (const type of Object.keys(meta)) {
    const hooks = widgetMetaHooks[type];
    if (!hooks || typeof hooks.import !== 'function') continue;
    try {
      await hooks.import(meta[type]);
    } catch (e) {
      /* 单个组件导入失败不影响其它数据 */
    }
  }
}

/* ---------------- 数据导入导出 ---------------- */
function buildBackupPayload() {
  return {
    app: 'qihang-nav',
    version: 2,
    exportedAt: new Date().toISOString(),
    groups: state.groups,
    activeGroupId: state.activeGroupId,
    settings: state.settings,
    widgets: buildWidgetMetaPayload()
  };
}

async function exportData() {
  // 组件配置存在各自的存储里，先读出来再生成备份
  await ensureWidgetMetaReady();
  const payload = buildBackupPayload();
  downloadBlob(
    JSON.stringify(payload, null, 2),
    profileFilePrefix('qihang-nav') + new Date().toISOString().slice(0, 10) + '.json',
    'application/json'
  );
  toast(i18n('settings.exportDone'));
}

/* ---------------- 导出为浏览器书签（Netscape Bookmark File） ---------------- */

function escapeBookmark(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildBookmarksHtml(rootName) {
  const now = Math.floor(Date.now() / 1000);
  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
    '    <DT><H3 ADD_DATE="' + now + '" LAST_MODIFIED="' + now + '">' + escapeBookmark(rootName) + '</H3>',
    '    <DL><p>'
  ];

  let folders = 0;
  let links = 0;

  const pushFolder = (indent, name) => {
    lines.push(
      indent + '<DT><H3 ADD_DATE="' + now + '" LAST_MODIFIED="' + now + '">' +
        escapeBookmark(name) + '</H3>'
    );
    lines.push(indent + '<DL><p>');
    folders += 1;
  };

  const pushLink = (indent, site) => {
    const url = normalizeUrl(site.url);
    if (!url) return;
    lines.push(
      indent + '<DT><A HREF="' + escapeBookmark(url) + '" ADD_DATE="' + now + '">' +
        escapeBookmark(site.title || hostOf(url) || url) + '</A>'
    );
    links += 1;
  };

  state.groups.forEach((g) => {
    const sites = g.items.filter((it) => it.kind !== 'folder' && normalizeUrl(it.url));
    const subFolders = g.items.filter((it) => it.kind === 'folder' && it.items.length);
    if (!sites.length && !subFolders.length) return;

    // 分组 → 一层文件夹；分组里的文件夹 → 再一层（与书签同步的层级一致）
    pushFolder('        ', g.name);
    sites.forEach((it) => pushLink('            ', it));
    subFolders.forEach((folder) => {
      pushFolder('            ', folder.title);
      folder.items.forEach((it) => pushLink('                ', it));
      lines.push('            </DL><p>');
    });
    lines.push('        </DL><p>');
  });

  lines.push('    </DL><p>', '</DL><p>', '');
  return { html: lines.join('\n'), folders, links };
}

function exportBookmarks() {
  const { html, folders, links } = buildBookmarksHtml(i18n('app.brand'));
  if (!links) {
    toast(i18n('settings.noSites'));
    return;
  }
  downloadBlob(
    html,
    profileFilePrefix('qihang-bookmarks') + new Date().toISOString().slice(0, 10) + '.html',
    'text/html;charset=utf-8'
  );
  toast(i18n('settings.bookmarksExported', { folders, links }));
}

async function importData(file) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.groups)) throw new Error('bad');
    state = normalizeData(parsed);
    ui.page = 0;
    save();
    applyLanguage(state.settings.lang);
    applySettings();
    renderAll();
    syncSettingsUI();
    // 组件配置（如 AI 的模型与提示词）写回各自的存储；旧备份没有这一段时直接跳过
    await applyWidgetMetaPayload(parsed.widgets);
    toast(i18n('settings.importDone', { n: totalItems() }));
  } catch (e) {
    toast(i18n('settings.importFailed'));
  }
}

/* ---------------- 事件绑定 ---------------- */
function bindBackupEvents() {
  $('dataExport').addEventListener('click', exportData);
  $('dataExportBookmarks').addEventListener('click', exportBookmarks);
  $('dataImportBtn').addEventListener('click', () => $('dataImport').click());
  $('dataImport').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm(i18n('settings.importConfirm', { name: currentProfileName() }))) return;
    await importData(file);
  });

  $('dataReset').addEventListener('click', () => {
    if (!window.confirm(i18n('settings.resetConfirm'))) return;
    state = normalizeData(defaultData());
    ui.page = 0;
    save();
    applyLanguage(state.settings.lang);
    applySettings();
    renderAll();
    syncSettingsUI();
    toast(i18n('settings.resetDone'));
  });
}

