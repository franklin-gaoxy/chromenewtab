/* 用户目录只存名称和当前选择。每个页面的用户 ID 在启动后固定，
   切换时整页重载，旧请求和延迟保存始终使用旧用户的键。 */
const PROFILES_KEY = 'qihang-profiles-v1';
let pageProfileId;
let profileIndex;
let profileReloading = false;

function profileKey(base, id = pageProfileId) {
  return id === 'default' ? base : base + ':' + id;
}

function profileFilePrefix(base, id = pageProfileId) {
  return base + (id === 'default' ? '' : '-' + id) + '-';
}

function profileName(profile) {
  return profile.name || i18n('profile.default');
}

function currentProfileName() {
  return profileName(profileIndex.users.find((p) => p.id === pageProfileId));
}

function emptyProfileData() {
  const id = uid('g');
  return {
    groups: [{ id, name: i18n('profile.home'), items: [] }],
    activeGroupId: id,
    settings: { ...DEFAULT_SETTINGS, lang: currentLangCode(), expandedSections: [] }
  };
}

async function readProfiles() {
  const index = await store.get(PROFILES_KEY);
  if (!index) return { activeId: 'default', users: [{ id: 'default', name: '' }] };
  if (!index.users.some((p) => p.id === index.activeId)) throw new Error(i18n('profile.loadFailed'));
  return index;
}

// 编辑目录与同步请求跨标签页互斥，防止切换时仍有上传或登录正在进行。
function withProfileLock(task) {
  return navigator.locks ? navigator.locks.request(PROFILES_KEY, task) : task();
}

async function flushProfile() {
  if (saveTimer) await saveNow();
  if (aiSaveTimer) await saveAiDataNow();
}

async function refreshProfiles(index) {
  if (profileReloading) return;
  if (index.activeId !== pageProfileId) {
    profileReloading = true;
    document.body.inert = true;
    clearInterval(autoBackupTimer);
    try {
      if (index.users.some((p) => p.id === pageProfileId)) await flushProfile();
    } finally {
      location.reload();
    }
    return;
  }
  profileIndex = index;
  renderProfiles();
}

async function initProfiles() {
  profileIndex = await readProfiles();
  pageProfileId = profileIndex.activeId;
  const refresh = async () => refreshProfiles(await readProfiles());
  if (IS_EXT) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[PROFILES_KEY]) refresh();
    });
  } else {
    window.addEventListener('storage', (e) => {
      if (e.key === PROFILES_KEY) refresh();
    });
  }
  window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
  window.addEventListener('focus', refresh);
}

async function eraseProfileData(id) {
  await Promise.all([STORE_KEY, SYNC_KEY, AI_STORE_KEY].map((key) => store.del(profileKey(key, id))));
  if (!window.indexedDB) return;
  await Promise.all([ICON_CACHE_DB, AUTO_BACKUP_DB_NAME].map((key) => new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(profileKey(key, id));
    req.onsuccess = resolve;
    req.onerror = () => reject(req.error);
  })));
}

async function changeProfile(action, id, name = '') {
  return withProfileLock(async () => {
    const index = await readProfiles();
    if (index.activeId !== pageProfileId) return refreshProfiles(index);
    const entry = index.users.find((p) => p.id === id);
    if (action !== 'create' && !entry) return refreshProfiles(index);
    if (action === 'create' || action === 'rename') {
      name = name.trim();
      if (!name || name.length > 24) throw new Error(i18n('profile.name'));
      if (index.users.some((p) => p.id !== id && profileName(p).toLowerCase() === name.toLowerCase())) {
        throw new Error(i18n('profile.duplicate'));
      }
    }

    if (action === 'create' || action === 'switch') {
      if (autoBackupRunning || aiBusy) throw new Error(i18n('profile.busy'));
      await flushProfile();
      if (action === 'create') {
        id = uid('p');
        await store.set(profileKey(STORE_KEY, id), emptyProfileData());
        index.users.push({ id, name });
      }
      index.activeId = id;
    } else if (action === 'rename') {
      entry.name = name;
    } else if (action === 'delete') {
      if (id === pageProfileId) return;
      index.users = index.users.filter((p) => p.id !== id);
    } else {
      return;
    }

    try {
      await store.set(PROFILES_KEY, index);
    } catch (err) {
      if (action === 'create') await store.del(profileKey(STORE_KEY, id));
      throw err;
    }
    await refreshProfiles(index);
    if (action === 'delete') await eraseProfileData(id);
  });
}

function renderProfiles() {
  const name = currentProfileName();
  $('profileLabel').textContent = name;
  $('profileButton').title = i18n('profile.switch', { name });
  $('syncProfile').textContent = i18n('profile.sync', { name });
  const list = $('profileList');
  list.replaceChildren();
  profileIndex.users.forEach((p) => {
    const current = p.id === pageProfileId;
    const row = document.createElement('div');
    row.className = 'profile-row' + (current ? ' current' : '');
    row.dataset.id = p.id;
    const button = (action, label, icon) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.action = action;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      if (icon) btn.innerHTML = icon;
      else btn.textContent = label;
      row.appendChild(btn);
      return btn;
    };
    const select = button('switch', profileName(p));
    if (current) select.setAttribute('aria-current', 'true');
    button('rename', i18n('common.rename'), ICONS.edit);
    if (!current) button('delete', i18n('common.delete'), ICONS.trash);
    list.appendChild(row);
  });
}

function editProfile(entry) {
  $('profileForm').hidden = false;
  $('profileAdd').hidden = true;
  $('profileForm').dataset.id = entry ? entry.id : '';
  $('profileSubmit').textContent = i18n(entry ? 'common.save' : 'profile.create');
  $('profileName').value = entry ? profileName(entry) : '';
  $('profileName').focus();
  $('profileName').select();
}

function closeProfileForm() {
  $('profileForm').hidden = true;
  $('profileAdd').hidden = false;
}

function toggleProfilePanel(open) {
  closeProfileForm();
  $('profilePanel').hidden = !open;
  $('profileButton').setAttribute('aria-expanded', String(open));
  if (open) renderProfiles();
}

function bindProfileEvents() {
  renderProfiles();
  let pending = false;
  const change = async (...args) => {
    if (pending) return;
    pending = true;
    try {
      await changeProfile(...args);
      closeProfileForm();
    } catch (err) {
      toast(err.message || i18n('profile.loadFailed'));
    } finally {
      pending = false;
    }
  };
  $('profileButton').addEventListener('click', () => toggleProfilePanel($('profilePanel').hidden));
  $('profileAdd').addEventListener('click', () => editProfile(null));
  $('profileCancel').addEventListener('click', closeProfileForm);
  $('profileForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('profileForm').dataset.id;
    change(id ? 'rename' : 'create', id, $('profileName').value);
  });
  $('profileList').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.parentElement.dataset.id;
    const entry = profileIndex.users.find((p) => p.id === id);
    const action = btn.dataset.action;
    if (action === 'rename') return editProfile(entry);
    if (id === pageProfileId) return toggleProfilePanel(false);
    if (action === 'delete' && !confirm(i18n('profile.delete', { name: profileName(entry) }))) return;
    change(action, id);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!$('profilePanel').hidden && !$('profiles').contains(e.target)) toggleProfilePanel(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('profilePanel').hidden) return;
    e.stopImmediatePropagation();
    toggleProfilePanel(false);
    $('profileButton').focus();
  });
}
