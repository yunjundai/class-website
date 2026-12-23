/* =========================================================
   後台管理中心互動邏輯 (admin.html)
   ========================================================= */

(function () {
  const api = window.ClassSite.api;
  const esc = api.escapeHtml;

  const state = {
    siteData: null,
    albums: [],
    pendingFiles: []
  };

  const PANEL_TITLES = {
    dashboard: '總覽儀表板',
    settings: '網站與導師設定',
    albums: 'Google Drive 相簿管理與上傳',
    announcements: '最新公告管理',
    contactbook: '每日聯絡簿管理',
    timetable: '每週課表編輯器',
    events: '行事曆活動管理',
    about: '幹部名單與榮譽榜',
    resources: '學習資源與檔案下載',
    cloud: 'GAS 雲端連線與安全設定'
  };

  // ---------- 啟動檢查 ----------
  async function init() {
    bindAuthEvents();
    if (api.getAuthToken()) {
      await enterDashboard();
    }
  }

  function bindAuthEvents() {
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = document.getElementById('login-password').value;
      const errEl = document.getElementById('login-error');
      const btn = document.getElementById('login-submit-btn');
      errEl.style.display = 'none';
      btn.disabled = true;
      btn.textContent = '驗證中...';
      try {
        await api.loginAdmin(pw);
        await enterDashboard();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = '登入後台';
      }
    });
  }

  let dashboardBound = false;
  async function enterDashboard() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('admin-layout').style.display = 'flex';

    if (!dashboardBound) {
      bindDashboardEvents();
      dashboardBound = true;
    }

    const res = await api.loadSiteData();
    state.siteData = res.data;
    refreshAllUI();
    await loadAdminAlbums(false);

    // 支援網址 hash 例如 admin.html#cloud
    const hash = window.location.hash.replace('#', '');
    if (hash && PANEL_TITLES[hash]) {
      switchPanel(hash);
    }
  }

  function switchPanel(name) {
    document.querySelectorAll('.admin-panel').forEach((p) => p.classList.remove('active'));
    document.querySelectorAll('.side-link').forEach((b) => b.classList.remove('active'));
    const panel = document.getElementById(`panel-${name}`);
    const link = document.querySelector(`.side-link[data-panel="${name}"]`);
    if (panel) panel.classList.add('active');
    if (link) link.classList.add('active');
    document.getElementById('topbar-title').textContent = PANEL_TITLES[name] || '後台管理';
    document.getElementById('admin-sidebar').classList.remove('open');
  }

  // ---------- 儲存到本機 / GAS ----------
  async function persistSiteData(successMsg) {
    try {
      const res = await api.saveSiteData(state.siteData);
      refreshAllUI();
      api.showToast(successMsg || (res.mode === 'cloud' ? '已同步儲存至 Google Sheets 雲端！' : '已儲存至本機瀏覽器！'));
    } catch (err) {
      api.showToast('儲存失敗：' + err.message);
      alert('雲端儲存發生錯誤：' + err.message + '\n（若登入已逾時請重新登入）');
    }
  }

  // ---------- 更新所有後台畫面 ----------
  function refreshAllUI() {
    const d = state.siteData;
    const isCloud = api.isCloudMode();
    const badge = document.getElementById('mode-badge');
    badge.className = 'mode-badge ' + (isCloud ? 'cloud' : 'local');
    badge.textContent = isCloud ? '☁️ GAS 雲端同步模式' : '💻 本機預覽模式';

    document.getElementById('side-class-name').textContent = d.settings.className || '班級網頁後台';
    document.getElementById('dash-anns').textContent = (d.announcements || []).length;
    document.getElementById('dash-cbs').textContent = (d.contactBooks || []).length;
    document.getElementById('dash-events').textContent = (d.events || []).length;
    document.getElementById('dash-albums').textContent = state.albums.length;
    document.getElementById('dash-drive-link').href = api.buildDriveFolderUrl(d.settings.driveFolderId);

    document.getElementById('dash-cloud-desc').innerHTML = isCloud
      ? `✅ 目前已成功串接 Google Apps Script 雲端後端，資料與相片將自動同步至您的 Google 帳號（資料夾 ID：<code>${esc(d.settings.driveFolderId)}</code>）。`
      : `ℹ️ 目前處於「<strong>本機預覽模式</strong>」，您修改的內容暫存於此瀏覽器。前往「<strong>GAS 雲端與安全</strong>」貼上免費的 Google Apps Script 網址後，即可跨裝置同步並直接讀寫您的 Google Drive 相簿！`;

    fillSettingsForm();
    renderAnnouncementsTable();
    renderContactBookTable();
    renderTimetableEditor();
    renderEventsTable();
    renderOfficersAndHonors();
    renderResourcesTable();
    document.getElementById('cloud-gas-url').value = api.getGasUrl();

    const uploadTip = document.getElementById('upload-mode-tip');
    uploadTip.textContent = isCloud ? '☁️ 直傳至 Google Drive' : '💻 本機範例相簿預覽上傳';
    uploadTip.className = 'tag ' + (isCloud ? 'tag-class' : 'tag-activity');
  }

  // ---------- 基本設定 ----------
  function fillSettingsForm() {
    const s = state.siteData.settings;
    setVal('set-schoolName', s.schoolName);
    setVal('set-className', s.className);
    setVal('set-academicYear', s.academicYear);
    setVal('set-motto', s.motto);
    document.getElementById('set-showMarquee').checked = Boolean(s.showMarquee);
    setVal('set-marquee', s.marquee);
    setVal('set-teacherName', s.teacherName);
    setVal('set-teacherTitle', s.teacherTitle);
    setVal('set-teacherEmail', s.teacherEmail);
    setVal('set-teacherAvatarEmoji', s.teacherAvatarEmoji);
    setVal('set-teacherMessage', s.teacherMessage);

    setVal('set-driveFolderInput', s.driveFolderUrl || s.driveFolderId);
    document.getElementById('parsed-folder-id').textContent = api.extractDriveFolderId(s.driveFolderId);
  }

  async function saveSettingsFromForm() {
    const s = state.siteData.settings;
    s.schoolName = getVal('set-schoolName');
    s.className = getVal('set-className');
    s.academicYear = getVal('set-academicYear');
    s.motto = getVal('set-motto');
    s.showMarquee = document.getElementById('set-showMarquee').checked;
    s.marquee = getVal('set-marquee');
    s.teacherName = getVal('set-teacherName');
    s.teacherTitle = getVal('set-teacherTitle');
    s.teacherEmail = getVal('set-teacherEmail');
    s.teacherAvatarEmoji = getVal('set-teacherAvatarEmoji') || '👩‍🏫';
    s.teacherMessage = getVal('set-teacherMessage');
    await persistSiteData('班級基本資訊已儲存！');
  }

  // ---------- 相簿管理與上傳 ----------
  async function loadAdminAlbums(forceRefresh) {
    const listEl = document.getElementById('album-manage-list');
    listEl.innerHTML = `<div class="empty-state"><div class="loading-spinner"></div>同步相簿中...</div>`;
    try {
      const res = await api.loadAlbums(state.siteData, { forceRefresh, includeHidden: true });
      state.albums = res.albums || [];
      document.getElementById('dash-albums').textContent = state.albums.length;
      renderAlbumSelectors();
      renderAlbumManageList();
    } catch (err) {
      listEl.innerHTML = `<div class="empty-state">⚠️ 載入相簿失敗：${esc(err.message)}</div>`;
    }
  }

  function renderAlbumSelectors() {
    const select = document.getElementById('upload-target-album');
    const opts = state.albums
      .map((a) => `<option value="${esc(a.id)}">📁 ${esc(a.name)}（${(a.photos || []).length} 張）</option>`)
      .join('');
    if (api.isCloudMode()) {
      const rootId = api.extractDriveFolderId(state.siteData.settings.driveFolderId);
      select.innerHTML = opts + `<option value="${esc(rootId)}">☁️ 直接上傳至根資料夾</option>`;
    } else {
      select.innerHTML = opts || '<option value="">請先建立相簿</option>';
    }
  }

  function renderAlbumManageList() {
    const container = document.getElementById('album-manage-list');
    if (state.albums.length === 0) {
      container.innerHTML = `<div class="empty-state">目前沒有相簿資料夾，可在上方建立新子相簿或直接上傳照片！</div>`;
      return;
    }

    container.innerHTML = state.albums
      .map((alb) => {
        const count = (alb.photos || []).length;
        const fallback = window.ClassSite.makeDemoPhoto(alb.name, `${count} 張`, '#2D8A6B', '#4EB08E', '📷');
        return `
        <div class="album-manage-row ${alb.hidden ? 'is-hidden' : ''}" data-alb-id="${esc(alb.id)}">
          <img class="album-manage-thumb" src="${esc(alb.coverUrl || fallback)}" alt="${esc(alb.name)}"
               onerror="this.onerror=null; this.src='${fallback}';" />
          <div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
              <input class="form-control alb-title-input" style="padding:6px 10px; font-weight:700; max-width:260px;"
                     value="${esc(alb.name)}" placeholder="自訂顯示名稱" />
              <span class="tag ${alb.hidden ? 'tag-important' : 'tag-class'}">${alb.hidden ? '已隱藏' : '前台顯示中'}</span>
              <span style="font-size:0.8rem; color:var(--text-muted);">共 ${count} 張相片</span>
            </div>
            <input class="form-control alb-desc-input" style="padding:6px 10px; font-size:0.84rem;"
                   value="${esc(alb.description || '')}" placeholder="輸入相簿簡短介紹（選填）" />
          </div>
          <div class="action-btns">
            <button class="btn btn-soft btn-sm btn-alb-save-meta">💾 儲存名稱</button>
            <button class="btn btn-outline btn-sm btn-alb-cover">🖼️ 選封面</button>
            <button class="btn ${alb.hidden ? 'btn-secondary' : 'btn-danger'} btn-sm btn-alb-toggle">${alb.hidden ? '👁️ 顯示' : '🙈 隱藏'}</button>
          </div>
        </div>`;
      })
      .join('');

    container.querySelectorAll('.album-manage-row').forEach((row) => {
      const albId = row.dataset.albId;
      const alb = state.albums.find((a) => a.id === albId);

      row.querySelector('.btn-alb-save-meta').addEventListener('click', async () => {
        state.siteData.albumMeta = state.siteData.albumMeta || {};
        state.siteData.albumMeta[albId] = {
          ...(state.siteData.albumMeta[albId] || {}),
          customTitle: row.querySelector('.alb-title-input').value.trim(),
          customDesc: row.querySelector('.alb-desc-input').value.trim()
        };
        await persistSiteData('已更新相簿名稱與簡介！');
        await loadAdminAlbums(false);
      });

      row.querySelector('.btn-alb-toggle').addEventListener('click', async () => {
        state.siteData.albumMeta = state.siteData.albumMeta || {};
        const cur = Boolean(state.siteData.albumMeta[albId] && state.siteData.albumMeta[albId].hidden);
        state.siteData.albumMeta[albId] = {
          ...(state.siteData.albumMeta[albId] || {}),
          hidden: !cur
        };
        await persistSiteData(!cur ? '已隱藏該相簿' : '已重新顯示該相簿');
        await loadAdminAlbums(false);
      });

      row.querySelector('.btn-alb-cover').addEventListener('click', () => openCoverPicker(alb));
    });
  }

  function openCoverPicker(album) {
    const photos = album.photos || [];
    if (photos.length === 0) {
      api.showToast('這本相簿內目前沒有照片可供選擇');
      return;
    }
    document.getElementById('cover-modal-title').textContent = `選擇「${album.name}」的封面照片`;
    const grid = document.getElementById('cover-picker-grid');
    grid.innerHTML = photos
      .map(
        (p) => `
      <div class="photo-tile" data-pid="${esc(p.id)}" style="border:${album.coverPhotoId === p.id ? '3px solid var(--primary)' : ''}">
        <img src="${esc(p.thumbUrl || p.fullUrl)}" alt="${esc(p.name)}" />
        <div class="photo-caption-bar">${esc(p.name)}</div>
      </div>`
      )
      .join('');

    grid.querySelectorAll('.photo-tile').forEach((tile) => {
      tile.addEventListener('click', async () => {
        state.siteData.albumMeta = state.siteData.albumMeta || {};
        state.siteData.albumMeta[album.id] = {
          ...(state.siteData.albumMeta[album.id] || {}),
          coverPhotoId: tile.dataset.pid
        };
        document.getElementById('cover-modal').classList.remove('open');
        await persistSiteData('已更新相簿封面！');
        await loadAdminAlbums(false);
      });
    });

    document.getElementById('cover-modal').classList.add('open');
  }

  function addFilesToUploadQueue(fileList) {
    Array.from(fileList || []).forEach((file) => {
      if (file.type && file.type.startsWith('image/')) {
        state.pendingFiles.push(file);
      }
    });
    renderUploadPreview();
  }

  function renderUploadPreview() {
    const grid = document.getElementById('upload-preview-grid');
    grid.innerHTML = '';
    state.pendingFiles.forEach((file, idx) => {
      const url = URL.createObjectURL(file);
      const div = document.createElement('div');
      div.className = 'upload-thumb';
      div.innerHTML = `<img src="${url}" alt="${esc(file.name)}" /><button class="remove-thumb" title="移除">✕</button>`;
      div.querySelector('.remove-thumb').addEventListener('click', () => {
        state.pendingFiles.splice(idx, 1);
        renderUploadPreview();
      });
      grid.appendChild(div);
    });
  }

  async function runPhotoUpload() {
    if (state.pendingFiles.length === 0) {
      api.showToast('請先選擇要上傳的照片！');
      return;
    }
    const targetAlbumId = document.getElementById('upload-target-album').value;
    const btn = document.getElementById('btn-start-upload');
    const progArea = document.getElementById('upload-progress-area');
    const progText = document.getElementById('upload-progress-text');
    const progFill = document.getElementById('upload-progress-fill');

    btn.disabled = true;
    progArea.style.display = 'block';
    const total = state.pendingFiles.length;
    let success = 0;

    for (let i = 0; i < total; i++) {
      const file = state.pendingFiles[i];
      progText.textContent = `正在上傳 (${i + 1} / ${total})：${file.name}...`;
      progFill.style.width = `${Math.round((i / total) * 100)}%`;
      try {
        await api.uploadPhoto(state.siteData, targetAlbumId, file, '');
        success++;
      } catch (err) {
        api.showToast(`上傳 ${file.name} 失敗：${err.message}`);
      }
    }

    progFill.style.width = '100%';
    progText.textContent = `✅ 上傳完成！成功 ${success} / ${total} 張照片`;
    state.pendingFiles = [];
    renderUploadPreview();
    btn.disabled = false;
    await loadAdminAlbums(true);
    setTimeout(() => {
      progArea.style.display = 'none';
    }, 2500);
  }

  // ---------- 公告 CRUD ----------
  function renderAnnouncementsTable() {
    const tbody = document.getElementById('ann-table-body');
    const list = (state.siteData.announcements || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    tbody.innerHTML = list.length
      ? list
          .map(
            (a) => `
          <tr>
            <td style="white-space:nowrap;">${esc(a.date)}</td>
            <td><span class="tag tag-class">${esc(a.category)}</span> ${a.pinned ? '📌' : ''}</td>
            <td><strong>${esc(a.title)}</strong></td>
            <td class="action-btns">
              <button class="btn btn-outline btn-sm" data-edit-ann="${esc(a.id)}">編輯</button>
              <button class="btn btn-danger btn-sm" data-del-ann="${esc(a.id)}">刪除</button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="empty-state">尚無公告</td></tr>';

    tbody.querySelectorAll('[data-edit-ann]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const a = state.siteData.announcements.find((x) => x.id === btn.dataset.editAnn);
        if (!a) return;
        setVal('ann-edit-id', a.id);
        setVal('ann-title', a.title);
        setVal('ann-category', a.category);
        setVal('ann-date', a.date);
        document.getElementById('ann-pinned').checked = Boolean(a.pinned);
        setVal('ann-content', a.content);
        document.getElementById('ann-form-title').textContent = '✏️ 編輯班級公告';
        document.getElementById('btn-ann-reset').style.display = 'inline-flex';
      });
    });

    tbody.querySelectorAll('[data-del-ann]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('確定要刪除這則公告嗎？')) return;
        state.siteData.announcements = state.siteData.announcements.filter((x) => x.id !== btn.dataset.delAnn);
        await persistSiteData('已刪除公告');
      });
    });
  }

  function resetAnnForm() {
    setVal('ann-edit-id', '');
    setVal('ann-title', '');
    setVal('ann-category', '重要通知');
    setVal('ann-date', todayStr());
    document.getElementById('ann-pinned').checked = false;
    setVal('ann-content', '');
    document.getElementById('ann-form-title').textContent = '➕ 新增班級公告';
    document.getElementById('btn-ann-reset').style.display = 'none';
  }

  // ---------- 聯絡簿 CRUD ----------
  function addContactBookRow(subject, text) {
    const container = document.getElementById('cb-items-editor');
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; gap:8px; align-items:center;';
    row.innerHTML = `
      <input class="form-control cb-subj" style="width:110px;" placeholder="科目" value="${esc(subject || '')}" />
      <input class="form-control cb-txt" style="flex:1;" placeholder="作業內容說明" value="${esc(text || '')}" />
      <button type="button" class="btn btn-danger btn-sm cb-del-row">✕</button>
    `;
    row.querySelector('.cb-del-row').addEventListener('click', () => row.remove());
    container.appendChild(row);
  }

  function resetContactBookForm() {
    setVal('cb-edit-id', '');
    setVal('cb-date', todayStr());
    setVal('cb-note', '');
    document.getElementById('cb-items-editor').innerHTML = '';
    addContactBookRow('國語', '');
    addContactBookRow('數學', '');
    document.getElementById('cb-form-title').textContent = '📝 新增聯絡簿';
    document.getElementById('btn-cb-reset').style.display = 'none';
  }

  function renderContactBookTable() {
    const tbody = document.getElementById('cb-table-body');
    const list = (state.siteData.contactBooks || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    tbody.innerHTML = list.length
      ? list
          .map(
            (b) => `
          <tr>
            <td><strong>${esc(b.date)}</strong></td>
            <td>${(b.items || []).length} 項</td>
            <td>${esc(b.note || '—')}</td>
            <td class="action-btns">
              <button class="btn btn-outline btn-sm" data-edit-cb="${esc(b.id)}">編輯</button>
              <button class="btn btn-danger btn-sm" data-del-cb="${esc(b.id)}">刪除</button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="empty-state">尚無聯絡簿紀錄</td></tr>';

    tbody.querySelectorAll('[data-edit-cb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = state.siteData.contactBooks.find((x) => x.id === btn.dataset.editCb);
        if (!b) return;
        setVal('cb-edit-id', b.id);
        setVal('cb-date', b.date);
        setVal('cb-note', b.note || '');
        document.getElementById('cb-items-editor').innerHTML = '';
        (b.items || []).forEach((it) => addContactBookRow(it.subject, it.text));
        document.getElementById('cb-form-title').textContent = `✏️ 編輯 ${b.date} 聯絡簿`;
        document.getElementById('btn-cb-reset').style.display = 'inline-flex';
      });
    });

    tbody.querySelectorAll('[data-del-cb]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('確定要刪除這天的聯絡簿嗎？')) return;
        state.siteData.contactBooks = state.siteData.contactBooks.filter((x) => x.id !== btn.dataset.delCb);
        await persistSiteData('已刪除聯絡簿');
      });
    });
  }

  // ---------- 課表編輯器 ----------
  function renderTimetableEditor() {
    const tt = state.siteData.timetable;
    const table = document.getElementById('timetable-editor');
    const dayNames = ['星期一', '星期二', '星期三', '星期四', '星期五'];

    let html = '<thead><tr><th>節次與時間</th>' + dayNames.map((d) => `<th>${d}</th>`).join('') + '</tr></thead><tbody>';
    (tt.periods || []).forEach((p, pIdx) => {
      html += `<tr>
        <td style="min-width:130px;">
          <input class="tt-edit-input tt-p-label" data-p="${pIdx}" value="${esc(p.label)}" style="margin-bottom:4px; font-weight:700;" />
          <input class="tt-edit-input tt-p-time" data-p="${pIdx}" value="${esc(p.time)}" style="font-size:0.76rem;" />
        </td>`;
      for (let dIdx = 0; dIdx < 5; dIdx++) {
        const val = (tt.days[dIdx] && tt.days[dIdx][pIdx]) || '';
        html += `<td><input class="tt-edit-input tt-cell" data-d="${dIdx}" data-p="${pIdx}" value="${esc(val)}" placeholder="空白" /></td>`;
      }
      html += '</tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
  }

  // ---------- 行事曆 CRUD ----------
  function renderEventsTable() {
    const tbody = document.getElementById('ev-table-body');
    const list = (state.siteData.events || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    tbody.innerHTML = list.length
      ? list
          .map(
            (ev) => `
          <tr>
            <td>${esc(ev.date)}</td>
            <td><span class="tag tag-activity">${esc(ev.type)}</span></td>
            <td><strong>${esc(ev.title)}</strong><div style="font-size:0.8rem; color:var(--text-sub);">${esc(ev.description || '')}</div></td>
            <td class="action-btns">
              <button class="btn btn-outline btn-sm" data-edit-ev="${esc(ev.id)}">編輯</button>
              <button class="btn btn-danger btn-sm" data-del-ev="${esc(ev.id)}">刪除</button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="empty-state">尚無行事曆活動</td></tr>';

    tbody.querySelectorAll('[data-edit-ev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ev = state.siteData.events.find((x) => x.id === btn.dataset.editEv);
        if (!ev) return;
        setVal('ev-edit-id', ev.id);
        setVal('ev-date', ev.date);
        setVal('ev-type', ev.type);
        setVal('ev-title', ev.title);
        setVal('ev-desc', ev.description || '');
        document.getElementById('ev-form-title').textContent = '✏️ 編輯活動';
        document.getElementById('btn-ev-reset').style.display = 'inline-flex';
      });
    });

    tbody.querySelectorAll('[data-del-ev]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('確定要刪除此活動嗎？')) return;
        state.siteData.events = state.siteData.events.filter((x) => x.id !== btn.dataset.delEv);
        await persistSiteData('已刪除活動');
      });
    });
  }

  function resetEventForm() {
    setVal('ev-edit-id', '');
    setVal('ev-date', todayStr());
    setVal('ev-type', '活動');
    setVal('ev-title', '');
    setVal('ev-desc', '');
    document.getElementById('ev-form-title').textContent = '➕ 新增行事曆活動';
    document.getElementById('btn-ev-reset').style.display = 'none';
  }

  // ---------- 幹部與榮譽榜 ----------
  function renderOfficersAndHonors() {
    const offEl = document.getElementById('off-manage-list');
    offEl.innerHTML = (state.siteData.officers || [])
      .map(
        (o) => `
      <div class="officer-chip" style="position:relative;">
        <button data-del-off="${esc(o.id)}" style="position:absolute; top:4px; right:6px; border:none; background:none; color:var(--coral); font-weight:700;">✕</button>
        <div class="officer-role">${esc(o.role)}</div>
        <div class="officer-name">${esc(o.name)}</div>
      </div>`
      )
      .join('');

    offEl.querySelectorAll('[data-del-off]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        state.siteData.officers = state.siteData.officers.filter((x) => x.id !== btn.dataset.delOff);
        await persistSiteData('已移除幹部');
      });
    });

    const tbody = document.getElementById('hon-table-body');
    const honors = (state.siteData.honors || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    tbody.innerHTML = honors.length
      ? honors
          .map(
            (h) => `
          <tr>
            <td>${esc(h.date)}</td>
            <td>${esc(h.badge)} ${esc(h.category)}</td>
            <td><strong>${esc(h.student)}</strong></td>
            <td>${esc(h.title)}</td>
            <td><button class="btn btn-danger btn-sm" data-del-hon="${esc(h.id)}">刪除</button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5" class="empty-state">尚無榮譽榜紀錄</td></tr>';

    tbody.querySelectorAll('[data-del-hon]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        state.siteData.honors = state.siteData.honors.filter((x) => x.id !== btn.dataset.delHon);
        await persistSiteData('已刪除榮譽紀錄');
      });
    });
  }

  // ---------- 學習資源 CRUD ----------
  function renderResourcesTable() {
    const tbody = document.getElementById('res-table-body');
    const list = state.siteData.resources || [];
    tbody.innerHTML = list.length
      ? list
          .map(
            (r) => `
          <tr>
            <td><span class="tag tag-class">${esc(r.category)}</span></td>
            <td><strong>${esc(r.title)}</strong><div style="font-size:0.8rem; color:var(--text-sub);">${esc(r.description || '')}</div></td>
            <td>${esc(r.type)}</td>
            <td class="action-btns">
              <button class="btn btn-outline btn-sm" data-edit-res="${esc(r.id)}">編輯</button>
              <button class="btn btn-danger btn-sm" data-del-res="${esc(r.id)}">刪除</button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="empty-state">尚無學習資源</td></tr>';

    tbody.querySelectorAll('[data-edit-res]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = state.siteData.resources.find((x) => x.id === btn.dataset.editRes);
        if (!r) return;
        setVal('res-edit-id', r.id);
        setVal('res-title', r.title);
        setVal('res-category', r.category);
        setVal('res-type', r.type);
        setVal('res-url', r.url);
        setVal('res-desc', r.description || '');
        document.getElementById('res-form-title').textContent = '✏️ 編輯學習資源';
        document.getElementById('btn-res-reset').style.display = 'inline-flex';
      });
    });

    tbody.querySelectorAll('[data-del-res]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('確定要刪除此資源嗎？')) return;
        state.siteData.resources = state.siteData.resources.filter((x) => x.id !== btn.dataset.delRes);
        await persistSiteData('已刪除資源');
      });
    });
  }

  function resetResForm() {
    setVal('res-edit-id', '');
    setVal('res-title', '');
    setVal('res-category', '學習單');
    setVal('res-type', 'PDF / Drive');
    setVal('res-url', '');
    setVal('res-desc', '');
    document.getElementById('res-form-title').textContent = '➕ 新增學習資源 / 檔案下載';
    document.getElementById('btn-res-reset').style.display = 'none';
  }

  // ---------- 綁定後台事件 ----------
  function bindDashboardEvents() {
    // 側欄切換
    document.querySelectorAll('.side-link').forEach((btn) => {
      btn.addEventListener('click', () => switchPanel(btn.dataset.panel));
    });
    document.querySelectorAll('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => switchPanel(btn.dataset.goto));
    });
    document.getElementById('mobile-side-toggle').addEventListener('click', () => {
      document.getElementById('admin-sidebar').classList.toggle('open');
    });

    // 登出 & 全域儲存
    document.getElementById('btn-logout').addEventListener('click', () => {
      api.setAuthToken('');
      location.reload();
    });
    document.getElementById('btn-global-save').addEventListener('click', () => saveSettingsFromForm());
    document.getElementById('btn-save-settings').addEventListener('click', () => saveSettingsFromForm());

    // Drive 資料夾綁定
    document.getElementById('set-driveFolderInput').addEventListener('input', (e) => {
      document.getElementById('parsed-folder-id').textContent = api.extractDriveFolderId(e.target.value);
    });
    document.getElementById('btn-save-drive-folder').addEventListener('click', async () => {
      const raw = getVal('set-driveFolderInput');
      const id = api.extractDriveFolderId(raw);
      if (!id) {
        api.showToast('請輸入有效的 Google Drive 資料夾網址或 ID');
        return;
      }
      state.siteData.settings.driveFolderId = id;
      state.siteData.settings.driveFolderUrl = api.buildDriveFolderUrl(id);
      api.clearAlbumCache();
      await persistSiteData('已更新 Google Drive 資料夾設定！');
      await loadAdminAlbums(true);
    });
    document.getElementById('btn-sync-albums').addEventListener('click', async () => {
      api.showToast('正在重新同步相簿...');
      await loadAdminAlbums(true);
      api.showToast('相簿已重新同步！');
    });

    // 建立子相簿
    document.getElementById('btn-create-album').addEventListener('click', async () => {
      const name = getVal('new-album-name');
      if (!name) return api.showToast('請輸入新相簿名稱');
      try {
        await api.createAlbumFolder(state.siteData, name, '');
        setVal('new-album-name', '');
        await loadAdminAlbums(true);
        api.showToast(`已建立新相簿「${name}」！`);
      } catch (err) {
        api.showToast('建立失敗：' + err.message);
      }
    });

    // 照片拖曳上傳
    const dropzone = document.getElementById('upload-dropzone');
    const fileInput = document.getElementById('upload-file-input');
    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      addFilesToUploadQueue(e.target.files);
      fileInput.value = '';
    });
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      addFilesToUploadQueue(e.dataTransfer.files);
    });
    document.getElementById('btn-clear-upload').addEventListener('click', () => {
      state.pendingFiles = [];
      renderUploadPreview();
    });
    document.getElementById('btn-start-upload').addEventListener('click', runPhotoUpload);

    // 封面彈窗關閉
    document.getElementById('cover-modal-close').addEventListener('click', () => {
      document.getElementById('cover-modal').classList.remove('open');
    });

    // 公告
    resetAnnForm();
    document.getElementById('btn-ann-reset').addEventListener('click', resetAnnForm);
    document.getElementById('btn-ann-save').addEventListener('click', async () => {
      const title = getVal('ann-title');
      const content = getVal('ann-content');
      if (!title) return api.showToast('請輸入公告標題');
      const editId = getVal('ann-edit-id');
      const obj = {
        id: editId || 'ann-' + Date.now(),
        title,
        category: getVal('ann-category'),
        date: getVal('ann-date') || todayStr(),
        pinned: document.getElementById('ann-pinned').checked,
        content
      };
      if (editId) {
        state.siteData.announcements = state.siteData.announcements.map((x) => (x.id === editId ? obj : x));
      } else {
        state.siteData.announcements = [obj, ...(state.siteData.announcements || [])];
      }
      resetAnnForm();
      await persistSiteData('公告已儲存！');
    });

    // 聯絡簿
    resetContactBookForm();
    document.getElementById('btn-cb-add-row').addEventListener('click', () => addContactBookRow('', ''));
    document.getElementById('btn-cb-reset').addEventListener('click', resetContactBookForm);
    document.getElementById('btn-cb-save').addEventListener('click', async () => {
      const date = getVal('cb-date') || todayStr();
      const note = getVal('cb-note');
      const items = [];
      document.querySelectorAll('#cb-items-editor > div').forEach((row) => {
        const subject = row.querySelector('.cb-subj').value.trim();
        const text = row.querySelector('.cb-txt').value.trim();
        if (text) items.push({ subject, text });
      });
      if (items.length === 0) return api.showToast('請至少填寫一項作業內容');
      const editId = getVal('cb-edit-id');
      const obj = { id: editId || 'cb-' + Date.now(), date, items, note };
      if (editId) {
        state.siteData.contactBooks = state.siteData.contactBooks.map((x) => (x.id === editId ? obj : x));
      } else {
        state.siteData.contactBooks = [obj, ...(state.siteData.contactBooks || [])];
      }
      resetContactBookForm();
      await persistSiteData('聯絡簿已儲存！');
    });

    // 課表儲存
    document.getElementById('btn-save-timetable').addEventListener('click', async () => {
      const tt = state.siteData.timetable;
      document.querySelectorAll('.tt-p-label').forEach((el) => {
        tt.periods[Number(el.dataset.p)].label = el.value.trim();
      });
      document.querySelectorAll('.tt-p-time').forEach((el) => {
        tt.periods[Number(el.dataset.p)].time = el.value.trim();
      });
      document.querySelectorAll('.tt-cell').forEach((el) => {
        const d = Number(el.dataset.d);
        const p = Number(el.dataset.p);
        tt.days[d] = tt.days[d] || [];
        tt.days[d][p] = el.value.trim();
      });
      await persistSiteData('每週課表已更新！');
    });

    // 行事曆
    resetEventForm();
    document.getElementById('btn-ev-reset').addEventListener('click', resetEventForm);
    document.getElementById('btn-ev-save').addEventListener('click', async () => {
      const title = getVal('ev-title');
      const date = getVal('ev-date');
      if (!title || !date) return api.showToast('請填寫活動日期與標題');
      const editId = getVal('ev-edit-id');
      const obj = {
        id: editId || 'ev-' + Date.now(),
        date,
        type: getVal('ev-type'),
        title,
        description: getVal('ev-desc')
      };
      if (editId) {
        state.siteData.events = state.siteData.events.map((x) => (x.id === editId ? obj : x));
      } else {
        state.siteData.events = [...(state.siteData.events || []), obj];
      }
      resetEventForm();
      await persistSiteData('行事曆活動已儲存！');
    });

    // 幹部與榮譽榜
    setVal('hon-date', todayStr());
    document.getElementById('btn-off-add').addEventListener('click', async () => {
      const role = getVal('off-role');
      const name = getVal('off-name');
      if (!role || !name) return api.showToast('請輸入職務與學生姓名');
      state.siteData.officers = [...(state.siteData.officers || []), { id: 'off-' + Date.now(), role, name }];
      setVal('off-role', '');
      setVal('off-name', '');
      await persistSiteData('已新增班級幹部！');
    });

    document.getElementById('btn-hon-add').addEventListener('click', async () => {
      const category = getVal('hon-category');
      const student = getVal('hon-student');
      const title = getVal('hon-title');
      if (!student || !title) return api.showToast('請輸入得獎學生與事蹟');
      state.siteData.honors = [
        {
          id: 'hon-' + Date.now(),
          badge: getVal('hon-badge') || '🌟',
          category: category || '優良表現',
          student,
          title,
          date: getVal('hon-date') || todayStr()
        },
        ...(state.siteData.honors || [])
      ];
      setVal('hon-student', '');
      setVal('hon-title', '');
      await persistSiteData('已新增榮譽榜紀錄！');
    });

    // 學習資源
    resetResForm();
    document.getElementById('btn-res-reset').addEventListener('click', resetResForm);
    document.getElementById('btn-res-save').addEventListener('click', async () => {
      const title = getVal('res-title');
      const url = getVal('res-url');
      if (!title || !url) return api.showToast('請填寫資源標題與連結');
      const editId = getVal('res-edit-id');
      const obj = {
        id: editId || 'res-' + Date.now(),
        title,
        category: getVal('res-category'),
        type: getVal('res-type') || '連結',
        url,
        description: getVal('res-desc'),
        date: todayStr()
      };
      if (editId) {
        state.siteData.resources = state.siteData.resources.map((x) => (x.id === editId ? obj : x));
      } else {
        state.siteData.resources = [obj, ...(state.siteData.resources || [])];
      }
      resetResForm();
      await persistSiteData('學習資源已儲存！');
    });

    // GAS 雲端設定
    document.getElementById('btn-save-gas-url').addEventListener('click', async () => {
      const url = getVal('cloud-gas-url');
      api.setGasUrl(url);
      if (api.isCloudMode()) {
        api.setAuthToken('');
        api.showToast('已設定 GAS 網址，請以雲端管理員密碼重新登入');
        setTimeout(() => location.reload(), 900);
      } else {
        refreshAllUI();
        api.showToast('已儲存設定（請確認網址格式為 https://script.google.com/macros/s/.../exec）');
      }
    });

    document.getElementById('btn-clear-gas-url').addEventListener('click', async () => {
      api.setGasUrl('');
      setVal('cloud-gas-url', '');
      refreshAllUI();
      await loadAdminAlbums(false);
      api.showToast('已切換回本機預覽模式');
    });

    document.getElementById('btn-test-gas').addEventListener('click', async () => {
      const url = getVal('cloud-gas-url');
      const resultEl = document.getElementById('gas-test-result');
      if (!url) {
        resultEl.innerHTML = '<span style="color:var(--coral);">⚠️ 請先貼上 GAS 網頁應用程式網址</span>';
        return;
      }
      api.setGasUrl(url);
      resultEl.innerHTML = '⏳ 正在測試連線至 Google Apps Script...';
      try {
        const res = await api.pingGas(state.siteData.settings.driveFolderId);
        resultEl.innerHTML = `<span style="color:var(--primary-dark); font-weight:700;">✅ 連線成功！已讀取到 Google Drive 資料夾：「${esc(res.folderName)}」（內含 ${res.subfolderCount} 個子相簿、${res.rootPhotoCount} 張根目錄相片）</span>`;
      } catch (err) {
        resultEl.innerHTML = `<span style="color:var(--coral); font-weight:700;">❌ 連線失敗：${esc(err.message)}</span>`;
      }
    });

    // 修改密碼
    document.getElementById('btn-change-pw').addEventListener('click', async () => {
      try {
        await api.changeAdminPassword(getVal('pw-old'), getVal('pw-new'));
        setVal('pw-old', '');
        setVal('pw-new', '');
        api.showToast('✅ 管理員密碼已成功更新！');
      } catch (err) {
        api.showToast('❌ ' + err.message);
      }
    });

    // JSON 匯出／匯入／重設
    document.getElementById('btn-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.siteData, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `class-website-backup-${todayStr()}.json`;
      a.click();
    });

    document.getElementById('import-json-input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        state.siteData = { ...window.ClassSite.getDefaultSiteData(), ...parsed };
        await persistSiteData('JSON 資料已匯入並還原！');
      } catch (err) {
        api.showToast('匯入失敗：JSON 格式錯誤');
      }
      e.target.value = '';
    });

    document.getElementById('btn-reset-demo').addEventListener('click', async () => {
      if (!confirm('確定要重設所有內容為預設範例資料嗎？')) return;
      state.siteData = window.ClassSite.getDefaultSiteData();
      await persistSiteData('已重設為預設範例資料');
    });
  }

  function todayStr() {
    return new Date().toISOString().slice(0, 10);
  }
  function getVal(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }
  function setVal(id, v) {
    const el = document.getElementById(id);
    if (el) el.value = v ?? '';
  }

  document.addEventListener('DOMContentLoaded', init);
})();
