/* ============================================================
 * 页面冒烟用例
 *
 * 由 tools/smoke/run.js 注入到 src/newtab.html 的临时副本里执行。
 * 结果写入 document.title，格式：name:ok | name:fail(detail)
 *
 * 新增用例：在下面按分组追加 ok('名字', 断言, 失败时的细节)
 * 用例只能依赖页面里已有的全局函数（grid / folder / backup / sync / bookmark-sync）
 * ============================================================ */

function runSmokeTests() {
  const results = [];
  const ok = (name, pass, detail) => {
    results.push(name + ':' + (pass ? 'ok' : 'fail' + (detail ? '(' + detail + ')' : '')));
  };
  const done = () => {
    document.title = results.join(' | ');
  };

  window.onerror = (msg) => {
    document.title = 'ERR:' + msg;
  };

  try {
    /* ---------------- 文件夹：合并 / 渲染 / 面板 ---------------- */
    const group = state.groups[0];
    state.activeGroupId = group.id;
    renderAll();

    const first = group.items[0];
    const second = group.items[1];
    mergeItems(group.id, second.id, group.id, first.id);

    const folder = group.items.find((it) => it.kind === 'folder');
    ok(
      'folder-merge',
      !!folder && folder.items.length === 2,
      folder ? 'items=' + folder.items.length : '没有生成文件夹'
    );

    const tile = document.querySelector('.tile-folder');
    ok('folder-tile', !!tile);

    if (tile) tile.click();
    const mask = document.getElementById('folderMask');
    const panel = document.getElementById('folderPanel');
    const cells = panel ? panel.querySelectorAll('.f-item').length : 0;
    ok('folder-panel', !!mask && !mask.hidden && cells === 3, 'cells=' + cells);
    const panelStyle = getComputedStyle(panel);
    ok(
      'folder-opaque',
      panelStyle.backdropFilter === 'none' || panelStyle.backdropFilter === '',
      'backdrop=' + panelStyle.backdropFilter
    );

    const firstGrid = panel.querySelector('.folder-grid');
    const gridCols = firstGrid
      ? getComputedStyle(firstGrid).gridTemplateColumns.split(' ').length
      : 0;
    ok('folder-cols', gridCols === folderColumns(), 'cols=' + gridCols + ' expect=' + folderColumns());

    // 用 offset* 量，避开入场动画的 transform
    const dx = Math.abs(panel.offsetLeft + panel.offsetWidth / 2 - window.innerWidth / 2);
    const dy = Math.abs(panel.offsetTop + panel.offsetHeight / 2 - window.innerHeight / 2);
    ok('folder-centered', dx < 2 && dy < 2, 'dx=' + Math.round(dx) + ' dy=' + Math.round(dy));

    // 面板内图标尺寸应与主页磁贴一致
    const mainIconEl = document.querySelector('#grid .tile-icon');
    const panelIconEl = panel.querySelector('.f-item-icon');
    ok(
      'folder-icon-size',
      !!mainIconEl &&
        !!panelIconEl &&
        mainIconEl.offsetWidth === panelIconEl.offsetWidth &&
        mainIconEl.offsetHeight === panelIconEl.offsetHeight,
      'main=' + (mainIconEl ? mainIconEl.offsetWidth : 'none') +
        ' panel=' + (panelIconEl ? panelIconEl.offsetWidth : 'none')
    );

    closeFolder();
    ok('folder-close', !!mask && mask.hidden);

    /* ---------------- 默认命名：文件夹 / 文件夹 2 ---------------- */
    ok('folder-name-1', folder.title === '文件夹', folder.title);

    mergeItems(group.id, group.items[2].id, group.id, group.items[1].id);
    const folderList = group.items.filter((it) => it.kind === 'folder');
    ok(
      'folder-name-2',
      folderList.length === 2 && folderList[1].title === '文件夹 2',
      folderList.map((it) => it.title).join(',')
    );

    /* ---------------- 数据层：备份结构 / 一层约束 ---------------- */
    const snapshot = JSON.parse(
      JSON.stringify({
        groups: state.groups,
        activeGroupId: state.activeGroupId,
        settings: state.settings
      })
    );
    const restored = normalizeData(snapshot);
    const restoredFolder = restored.groups[0].items.find((it) => it.kind === 'folder');
    ok('backup-roundtrip', !!restoredFolder && restoredFolder.items.length === 2);

    /* ---------------- 备份载荷：含组件配置元数据、不含会话 ---------------- */
    const keepAiData = aiData;
    aiData = normalizeAiData({
      models: [
        {
          id: 'm_test',
          name: 'Test',
          base: 'https://api.test/v1',
          model: 'test-model',
          key: 'sk-test',
          temperature: 0.5
        }
      ],
      activeModelId: 'm_test',
      prompts: [],
      conversations: [{ id: 'c_test', title: 'C', messages: [{ role: 'user', content: 'hi' }] }]
    });
    const metaPayload = buildBackupPayload();
    ok(
      'backup-widgets-meta',
      !!metaPayload.widgets &&
        !!metaPayload.widgets.ai &&
        metaPayload.widgets.ai.models[0].key === 'sk-test',
      JSON.stringify(metaPayload.widgets)
    );
    ok(
      'backup-no-conversations',
      JSON.stringify(metaPayload.widgets).indexOf('conversations') < 0,
      'conversations-leaked'
    );
    aiData = keepAiData;

    const nested = normalizeData({
      groups: [
        {
          id: 'g_nest',
          name: '嵌套',
          items: [
            {
              id: 'f_nest',
              kind: 'folder',
              title: 'F',
              items: [
                { id: 'i_a', title: 'a', url: 'a.example.com' },
                {
                  id: 'f_inner',
                  kind: 'folder',
                  title: 'inner',
                  items: [{ id: 'i_b', title: 'b', url: 'b.example.com' }]
                }
              ]
            }
          ]
        }
      ]
    });
    const nestedItems = nested.groups[0].items[0].items;
    ok('folder-one-level', nestedItems.length === 1, 'items=' + nestedItems.length);

    /* ---------------- 远程同步：字段白名单 / 合并 ---------------- */
    const payload = buildSyncPayload();
    const payloadFolder = payload.groups[0].items.find((it) => it.kind === 'folder');
    ok('sync-payload', !!payloadFolder && payloadFolder.items.length === 2);

    const merged = mergeGroups([], payload.groups);
    const mergedFolder = merged[0].items.find((it) => it.kind === 'folder');
    ok('sync-merge', !!mergedFolder && mergedFolder.items.length === 2);

    /* ---------------- 书签 HTML 导出 ---------------- */
    const html = buildBookmarksHtml('启航导航').html;
    ok('bookmarks-html', (html.match(/<DL><p>/g) || []).length >= 4);
    const urls = collectGroupUrls(group).size;
    ok('collect-urls', urls === 12, 'size=' + urls);

    /* ---------------- 书签 ↔ 主页（伪造 chrome.bookmarks） ---------------- */
    const nodes = new Map();
    let seq = 0;
    const makeNode = (title, parentId, url) => {
      const node = { id: 'b' + ++seq, title, parentId };
      if (url) node.url = url;
      else node.children = [];
      nodes.set(node.id, node);
      if (parentId) nodes.get(parentId).children.push(node);
      return node;
    };

    window.chrome = window.chrome || {};
    window.chrome.bookmarks = {
      async getChildren(id) {
        const node = nodes.get(id);
        return node && node.children ? node.children.slice() : [];
      },
      async create(info) {
        return makeNode(info.title || '', info.parentId, info.url);
      },
      async getTree() {
        return [nodes.get('root')];
      }
    };

    nodes.set('root', { id: 'root', title: '', children: [] });
    const src = makeNode('导入源', 'root');
    makeNode('站点A', src.id, 'https://a.example.com');
    const job = makeNode('工作', src.id);
    makeNode('站点B', job.id, 'https://b.example.com');
    const deep = makeNode('深层', job.id);
    makeNode('站点C', deep.id, 'https://c.example.com');
    const tools = makeNode('工具', src.id);
    makeNode('站点D', tools.id, 'https://d.example.com');

    state.groups.push({ id: 'g_smoke_keep', name: '冒烟-保留目录', items: [] });
    state.groups.push({ id: 'g_smoke_flat', name: '冒烟-仅当前', items: [] });

    doSyncBookmarksToGroup({ sourceId: src.id, groupId: 'g_smoke_keep', keepFolders: true })
      .then(() => {
        const g = groupById('g_smoke_keep');
        const work = g.items.find((it) => it.kind === 'folder' && it.title === '工作');
        const tool = g.items.find((it) => it.kind === 'folder' && it.title === '工具');
        const aRoot = g.items.find((it) => it.kind !== 'folder' && it.url.indexOf('a.example.com') >= 0);
        ok(
          'bm-import-keep',
          !!work && work.items.length === 2 && !!tool && tool.items.length === 1 && !!aRoot
        );
        ok(
          'bm-import-deep-flat',
          !!work && work.items.some((it) => it.url.indexOf('c.example.com') >= 0)
        );
        return doSyncBookmarksToGroup({
          sourceId: src.id,
          groupId: 'g_smoke_flat',
          keepFolders: false
        });
      })
      .then(() => {
        const g = groupById('g_smoke_flat');
        ok(
          'bm-import-flat',
          g.items.length === 1 && g.items[0].url.indexOf('a.example.com') >= 0,
          'items=' + g.items.length
        );
        return doSyncGroupsToBookmarks('root');
      })
      .then(() => {
        const root = nodes.get('root');
        const groupFolder = root.children.find((c) => c.title === '首页');
        const keepFolder = root.children.find((c) => c.title === '冒烟-保留目录');
        const sub = keepFolder && keepFolder.children.find((c) => !c.url && c.title === '工作');
        ok('bm-export-group', !!groupFolder);
        ok('bm-export-sub', !!sub && sub.children.filter((c) => c.url).length === 2);

        /* ---------------- 大文件夹（120 个图标）展示 ---------------- */
        const sites = [];
        for (let i = 0; i < 120; i += 1) {
          sites.push({
            id: 'i_many_' + i,
            title: '站点' + i,
            url: 'https://s' + i + '.example.com',
            icon: ''
          });
        }
        state.groups.push({
          id: 'g_many',
          name: '大文件夹测试',
          items: [{ id: 'f_many', kind: 'folder', title: '大文件夹', items: sites }]
        });
        const prevActiveGroup = state.activeGroupId;
        state.activeGroupId = 'g_many';
        renderAll();

        const manyTile = document.querySelector('.tile-folder[data-id="f_many"]');
        ok('many-tile', !!manyTile);
        if (manyTile) manyTile.click();

        const manyPanel = document.getElementById('folderPanel');
        const box = manyPanel.getBoundingClientRect();
        ok(
          'many-in-viewport',
          box.top >= 0 &&
            box.bottom <= window.innerHeight + 1 &&
            box.left >= 0 &&
            box.right <= window.innerWidth + 1,
          'top=' + Math.round(box.top) + ' bottom=' + Math.round(box.bottom) + ' vh=' + window.innerHeight
        );

        const manyGrid = manyPanel.querySelector('.folder-grid');
        ok(
          'many-scrollable',
          !!manyGrid && manyGrid.scrollHeight > manyGrid.clientHeight,
          manyGrid ? manyGrid.scrollHeight + '/' + manyGrid.clientHeight : 'no grid'
        );
        ok(
          'many-no-hscroll',
          !!manyGrid && manyGrid.scrollWidth <= manyGrid.clientWidth + 1,
          manyGrid ? manyGrid.scrollWidth + '/' + manyGrid.clientWidth : 'no grid'
        );

        // 重绘（如删掉一项）后滚动位置不应跳回顶部
        if (manyGrid) manyGrid.scrollTop = 200;
        renderAll();
        const keptScroll = document.querySelector('.folder-grid');
        ok('many-scroll-kept', !!keptScroll && keptScroll.scrollTop > 0,
          'scrollTop=' + (keptScroll ? keptScroll.scrollTop : 'none'));

        // 面板内的滚轮不能穿透到底层（翻页 / 切分组）
        const pageBefore = ui.page;
        const groupBefore = state.activeGroupId;
        const wheelEvt = new WheelEvent('wheel', {
          deltaY: 120,
          bubbles: true,
          cancelable: true
        });
        keptScroll.dispatchEvent(wheelEvt);
        ok(
          'folder-wheel-passthrough',
          !wheelEvt.defaultPrevented && ui.page === pageBefore && state.activeGroupId === groupBefore,
          'prevented=' + wheelEvt.defaultPrevented + ' page=' + ui.page + '/' + pageBefore
        );

        // 面板内过滤：站点11 应命中 站点11 + 站点110~119
        const filterInput = manyPanel.querySelector('.folder-filter-input');
        ok('folder-filter-input', !!filterInput);
        if (filterInput) {
          filterInput.value = '站点11';
          filterInput.dispatchEvent(new Event('input'));
          // 模糊匹配带顺序兜底，命中数不精确，只要明显减少即可
          const matched = manyPanel.querySelectorAll('.f-item:not(.f-add)').length;
          ok('folder-filter', matched > 0 && matched < 120, 'matched=' + matched);
          filterInput.value = 'zzzz-no-hit';
          filterInput.dispatchEvent(new Event('input'));
          ok(
            'folder-filter-empty',
            !!manyPanel.querySelector('.folder-empty-tip')
          );
          filterInput.value = '';
          filterInput.dispatchEvent(new Event('input'));
        }

        closeFolder();
        state.groups = state.groups.filter((g) => g.id !== 'g_many');
        state.activeGroupId = prevActiveGroup;
        renderAll();

        /* ---------------- 书签侧边栏：点外部自动收起 ---------------- */
        openBookmarkPanel();
        const bmPanel = document.getElementById('bmPanel');
        ok('bm-open', !!bmPanel && !bmPanel.hidden);

        const pointerDown = (node) =>
          node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

        pointerDown(bmPanel);
        ok('bm-keep-inside', !bmPanel.hidden);

        pointerDown(document.getElementById('bmHandle'));
        ok('bm-keep-handle', !bmPanel.hidden);

        pointerDown(document.body);
        ok('bm-autoclose', bmPanel.hidden);

        /* ---------------- 设置区块折叠（默认折叠） ---------------- */
        const autoHeads = document.querySelectorAll('.drawer-body h3.collapse-head');
        ok('settings-collapse-auto', autoHeads.length === 7, 'n=' + autoHeads.length);

        initCollapsibleSections();
        const dataSection = document.querySelector('.setting-block[data-section="data"]');
        const dataHead = dataSection.querySelector('h3.collapse-head');
        ok('settings-collapse-default', dataSection.classList.contains('collapsed'));

        dataHead.click();
        ok(
          'settings-expand',
          !dataSection.classList.contains('collapsed') &&
            state.settings.expandedSections.indexOf('data') >= 0
        );

        dataHead.click();
        ok(
          'settings-collapse',
          dataSection.classList.contains('collapsed') &&
            state.settings.expandedSections.indexOf('data') < 0
        );

        /* ---------------- 网站图标打开方式 ---------------- */
        ok('site-open-default', normalizeData({}).settings.siteOpenMode === 'tab');
        ok(
          'site-open-migrate',
          normalizeData({ settings: { openInNewTab: false } }).settings.siteOpenMode === 'current'
        );

        const siteModeSelect = $('optSiteOpenMode');
        const previousSiteMode = state.settings.siteOpenMode;
        const previousLinkMode = state.settings.openInNewTab;
        const previousOpenUrl = openUrl;
        let opened;
        const selectSiteMode = (mode) => {
          siteModeSelect.value = mode;
          siteModeSelect.dispatchEvent(new Event('change'));
        };
        const clickSiteMenu = (node, key) => {
          node.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
          const button = Array.from($('itemMenu').querySelectorAll('button'))
            .find((btn) => btn.textContent === i18n(key));
          opened = null;
          if (button) button.click();
        };
        try {
          openUrl = (url, target) => { opened = { url, target }; };
          selectSiteMode('current');
          syncSettingsUI();
          ok(
            'site-open-setting',
            siteModeSelect.value === 'current' && state.settings.openInNewTab === previousLinkMode &&
              normalizeData(buildBackupPayload()).settings.siteOpenMode === 'current'
          );

          const siteTile = $('grid').querySelector('.tile:not(.tile-folder):not(.add)');
          const site = findItem(siteTile.dataset.group, siteTile.dataset.id);
          siteTile.click();
          ok('site-open-current', opened?.url === site.url && opened.target === 'current');
          clickSiteMenu(siteTile, 'menu.open');
          ok('site-menu-default-open', opened?.url === site.url && opened.target === 'current');
          clickSiteMenu(siteTile, 'menu.openNewTab');
          ok('site-menu-new-tab', opened?.url === site.url && opened.target === 'tab');

          openFolder(group.id, folder);
          const folderSite = $('folderPanel').querySelector('.f-item:not(.f-add)');
          clickSiteMenu(folderSite, 'menu.openNewWindow');
          ok(
            'folder-site-menu-new-window',
            opened?.url === folder.items[0].url && opened.target === 'window'
          );
          selectSiteMode('tab');
          folderSite.click();
          ok('folder-site-open-tab', opened?.url === folder.items[0].url && opened.target === 'tab');
        } finally {
          openUrl = previousOpenUrl;
          selectSiteMode(previousSiteMode);
          hideMenu();
          closeFolder();
        }

        /* ---------------- 界面语言（i18n） ---------------- */
        const zhDeleted = i18n('menu.deleted');
        applyLanguage('en');
        ok(
          'i18n-en',
          i18n('menu.deleted') === 'Deleted' && document.documentElement.lang === 'en',
          i18n('menu.deleted')
        );
        ok(
          'i18n-dom',
          document.getElementById('settingsTitle').textContent === 'Settings',
          document.getElementById('settingsTitle').textContent
        );
        ok(
          'i18n-fallback',
          i18n('__missing_key__') === '__missing_key__',
          i18n('__missing_key__')
        );
        applyLanguage('zh');
        ok(
          'i18n-back',
          i18n('menu.deleted') === zhDeleted && document.documentElement.lang === 'zh-CN',
          i18n('menu.deleted')
        );

        /* ---------------- 定时备份：到期判断 ---------------- */
        const keepEnabled = state.settings.autoBackupEnabled;
        const keepTime = state.settings.autoBackupTime;
        const keepLastRun = state.settings.autoBackupLastRun;

        state.settings.autoBackupEnabled = true;
        state.settings.autoBackupTime = '00:00';
        state.settings.autoBackupLastRun = '';
        ok('auto-backup-due', autoBackupDue(new Date()) === true);

        state.settings.autoBackupLastRun = autoBackupDateKey(new Date());
        ok('auto-backup-once-a-day', autoBackupDue(new Date()) === false);

        state.settings.autoBackupTime = '23:59';
        state.settings.autoBackupLastRun = '';
        const midnight = new Date();
        midnight.setHours(0, 0, 0, 0);
        ok('auto-backup-before-time', autoBackupDue(midnight) === false);

        state.settings.autoBackupEnabled = false;
        ok('auto-backup-disabled', autoBackupDue(new Date()) === false);

        state.settings.autoBackupEnabled = keepEnabled;
        state.settings.autoBackupTime = keepTime;
        state.settings.autoBackupLastRun = keepLastRun;

        /* ---------------- 分组拖拽排序 ---------------- */
        const railBaseOrder = state.groups.map((g) => g.id).join(',');
        state.groups.push({ id: 'g_smoke', name: '冒烟分组', items: [] });
        moveGroup('g_smoke', state.groups[0].id, false);
        ok(
          'rail-reorder-first',
          state.groups[0].id === 'g_smoke',
          state.groups.map((g) => g.id).join(',')
        );
        moveGroup('g_smoke', state.groups[state.groups.length - 1].id, true);
        ok(
          'rail-reorder-last',
          state.groups[state.groups.length - 1].id === 'g_smoke',
          state.groups.map((g) => g.id).join(',')
        );
        state.groups = state.groups.filter((g) => g.id !== 'g_smoke');
        save();
        renderAll();
        ok(
          'rail-reorder-restore',
          state.groups.map((g) => g.id).join(',') === railBaseOrder,
          state.groups.map((g) => g.id).join(',')
        );

        /* ---------------- 图标节点复用（切分组不重新请求） ---------------- */
        const iconSvg =
          '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">' +
          '<rect width="32" height="32" fill="#09f"/></svg>';
        const iconItem = {
          id: 'i_icon',
          url: 'https://example.com',
          title: 'Icon',
          icon: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvg)
        };
        const iconBoxA = document.createElement('div');
        const iconBoxB = document.createElement('div');
        paintIcon(iconBoxA, iconItem);
        const iconImgA = iconBoxA.querySelector('img');
        paintIcon(iconBoxB, iconItem);
        const iconImgB = iconBoxB.querySelector('img');
        ok(
          'icon-img-reuse',
          !!iconImgA && iconImgA === iconImgB,
          iconImgA === iconImgB ? 'same-node' : 'rebuilt'
        );

        /* ---------------- 高清图标开关：默认关闭、不覆盖已有地址 ---------------- */
        ok('icon-auto-off-default', state.settings.iconAutoFetch === false);

        const plainItem = { id: 'i_plain', url: 'https://example.com', title: 'Plain' };
        paintIcon(document.createElement('div'), plainItem);
        ok('icon-auto-off-no-write', !plainItem.icon, String(plainItem.icon));

        const keepIconAuto = state.settings.iconAutoFetch;
        state.settings.iconAutoFetch = true;
        let iconAutoSafe = true;
        try {
          paintIcon(document.createElement('div'), {
            id: 'i_auto',
            url: 'https://example.com',
            title: 'Auto'
          });
        } catch (e) {
          iconAutoSafe = false;
        }
        state.settings.iconAutoFetch = keepIconAuto;
        ok('icon-auto-on-safe', iconAutoSafe);

        /* ---------------- 图标本地缓存开关（IndexedDB） ---------------- */
        ok('icon-cache-default', state.settings.iconCache === true);
        ok('icon-cache-net-first-default', state.settings.iconCacheNetFirst === false);

        const cacheBox = document.getElementById('optIconCache');
        const netBox = document.getElementById('optIconNetFirst');
        ok('icon-cache-switch-exists', !!cacheBox && !!netBox);

        const keepIconCache = state.settings.iconCache;
        state.settings.iconCache = false;
        syncIconCacheSwitch();
        ok('icon-cache-subswitch-disabled', netBox.disabled === true);

        let iconCacheOffSafe = true;
        try {
          paintIcon(document.createElement('div'), {
            id: 'i_cache_off',
            url: 'https://example.com',
            title: 'CacheOff'
          });
        } catch (e) {
          iconCacheOffSafe = false;
        }
        ok('icon-cache-off-safe', iconCacheOffSafe);

        state.settings.iconCache = keepIconCache;
        syncIconCacheSwitch();
        ok('icon-cache-subswitch-restored', netBox.disabled === !keepIconCache);

        /* ---------------- 图标候选来源数量 ---------------- */
        const candList = iconCandidateList('https://mail.qq.com/');
        ok('icon-candidates-many', candList.length >= 14, 'n=' + candList.length);

        /* ---------------- 输入网址过程中不拉图标 ---------------- */
        openLinkModal({ groupId: state.groups[0].id });
        const urlField = document.getElementById('fUrl');
        urlField.value = 'https://mail.qq.com';
        urlField.dispatchEvent(new Event('input'));
        const candBox = document.getElementById('iconCandidates');
        ok('url-input-no-fetch', candBox.children.length === 0, 'n=' + candBox.children.length);
        ok(
          'url-input-letter-only',
          document.getElementById('iconPreviewImg').hidden === true,
          'hidden=' + document.getElementById('iconPreviewImg').hidden
        );
        closeModal('linkMask');

        /* ---------------- 已选文字图标时，输入地址不覆盖预览 ---------------- */
        openLinkModal({ groupId: state.groups[0].id });
        letterIconValue = letterIconDataUrl('测', '#3b82f6');
        updateIconPreview();
        const keptSrc = document.getElementById('iconPreviewImg').getAttribute('src');
        const urlField2 = document.getElementById('fUrl');
        urlField2.value = 'https://mail.qq.com';
        urlField2.dispatchEvent(new Event('input'));
        ok(
          'letter-icon-kept',
          document.getElementById('iconPreviewImg').getAttribute('src') === keptSrc,
          'src-changed'
        );

        // 停手后仍应拉候选供改选，但预览继续显示文字图标
        refreshIconForUrl();
        ok(
          'letter-icon-candidates-still',
          document.getElementById('iconCandidates').children.length > 0,
          'n=' + document.getElementById('iconCandidates').children.length
        );
        ok(
          'letter-icon-preview-kept',
          document.getElementById('iconPreviewImg').getAttribute('src') === keptSrc,
          'src-changed'
        );
        letterIconValue = '';
        closeModal('linkMask');
      })
      .then(async () => {
        /* ---------------- AI：温度可选 + 模型只支持默认温度时自动重试 ---------------- */
        ok('ai-temp-empty-null', aiNormalizeTemperature('') === null);
        ok('ai-temp-undef-null', aiNormalizeTemperature(undefined) === null);
        ok('ai-temp-clamp', aiNormalizeTemperature(9) === 2 && aiNormalizeTemperature(-1) === 0);
        ok('ai-temp-number', aiNormalizeTemperature('0.3') === 0.3);

        const realFetch = window.fetch;
        const bodies = [];
        const mockFetch = (failFirstTime) => {
          bodies.length = 0;
          let n = 0;
          window.fetch = function (url, init) {
            const body = JSON.parse(init.body);
            bodies.push(body);
            n += 1;
            const fail = failFirstTime && n === 1;
            const payload = fail
              ? {
                  error: {
                    message:
                      "Unsupported value: 'temperature' does not support 0.7 with this model. " +
                      'Only the default (1) value is supported.'
                  }
                }
              : { choices: [{ message: { content: 'ok' } }] };
            return Promise.resolve(
              new Response(JSON.stringify(payload), {
                status: fail ? 400 : 200,
                headers: { 'Content-Type': 'application/json' }
              })
            );
          };
        };

        const smokeModel = {
          id: 'm_smoke_temp',
          name: 'smoke',
          base: 'https://smoke.local/v1',
          model: 'gpt-x',
          key: '',
          temperature: 0.7
        };

        mockFetch(true);
        let reply = '';
        try {
          reply = await aiChatCompletion({
            model: smokeModel,
            messages: [{ role: 'user', content: 'hi' }]
          });
        } catch (e) {
          reply = 'ERR:' + (e && e.message);
        }
        ok('ai-temp-retry-reply', reply === 'ok', reply);
        ok('ai-temp-retry-calls', bodies.length === 2, 'calls=' + bodies.length);
        ok('ai-temp-retry-first-has', !!bodies[0] && bodies[0].temperature === 0.7);
        ok('ai-temp-retry-second-none', !!bodies[1] && !('temperature' in bodies[1]));

        mockFetch(false);
        const noTempModel = Object.assign({}, smokeModel, { temperature: null });
        try {
          await aiChatCompletion({
            model: noTempModel,
            messages: [{ role: 'user', content: 'hi' }]
          });
        } catch (e) {
          /* 忽略：只关心请求体 */
        }
        ok(
          'ai-temp-null-omitted',
          bodies.length === 1 && !('temperature' in bodies[0]),
          'calls=' + bodies.length
        );

        window.fetch = realFetch;

        /* ---------------- 用户隔离：旧键、空白用户、账号与备份清理 ---------------- */
        const otherId = uid('p');
        const other = { id: otherId, name: 'smoke-user' };
        const testIndex = { activeId: pageProfileId, users: [...profileIndex.users, other] };
        const blank = emptyProfileData();
        ok('profile-blank', blank.groups.length === 1 && blank.groups[0].items.length === 0 &&
          blank.activeGroupId === blank.groups[0].id && !blank.settings.autoBackupEnabled);
        const keys = [STORE_KEY, SYNC_KEY, AI_STORE_KEY, ICON_CACHE_DB, AUTO_BACKUP_DB_NAME];
        ok('profile-legacy', keys.every((key) => profileKey(key, 'default') === key));
        ok('profile-separate', keys.every((key) => profileKey(key, otherId) !== profileKey(key)));
        $('profileButton').click();
        ok('profile-menu', !$('profilePanel').hidden && $('profileList').querySelector('[aria-current]'));
        $('profileAdd').click();
        ok('profile-create-form', !$('profileForm').hidden && !$('profileName').value);
        toggleProfilePanel(false);
        const account = { server: 'https://example.org', username: 'Smoke', token: 'mock', userId: otherId };
        const otherKey = profileKey(SYNC_KEY, otherId);
        await store.set(otherKey, account);
        try {
          const rejected = (candidate) => checkSyncOwner(testIndex, candidate).then(() => false, () => true);
          ok('profile-block-account', await rejected({ server: account.server + '/', username: 'smoke' }));
          ok('profile-block-alias', await rejected({ ...account, server: 'https://other.example.org' }));
          ok('profile-allow-account', !await rejected({ server: account.server, username: 'other' }));
          ok('profile-no-token-export', !JSON.stringify(buildBackupPayload()).includes(otherId) &&
            !JSON.stringify(buildSyncPayload()).includes(otherId));
        } finally {
          await store.del(otherKey);
        }
        const otherFile = profileFilePrefix('qihang-nav', otherId) + '2001-01-01.json';
        ok('profile-backup-name', !!autoBackupMatch(autoBackupFileName(new Date())) && !autoBackupMatch(otherFile));
        const removed = [];
        await autoBackupCleanup({
          values: () => [otherFile, autoBackupFileName(new Date(2001, 0, 1))].map((name) => ({ kind: 'file', name })),
          removeEntry: (name) => removed.push(name)
        }, 1);
        ok('profile-backup-cleanup', removed.length === 1 && removed[0] !== otherFile);

        done();
      })
      .catch((err) => {
        document.title = 'ERR:' + (err && err.message ? err.message : err);
      });
  } catch (err) {
    document.title = 'ERR:' + (err && err.message ? err.message : err);
  }
}
