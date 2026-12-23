/* =========================================================
   前台班級網頁互動邏輯 (index.html)
   ========================================================= */

(function () {
  const api = window.ClassSite.api;
  const esc = api.escapeHtml;

  const state = {
    siteData: null,
    albums: [],
    albumMode: 'gallery', // 'gallery' | 'embed'
    albumSource: 'demo',
    activeAlbum: null,
    annFilter: '全部',
    resFilter: '全部',
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    lightboxIndex: 0,
    slideshowTimer: null
  };

  // ---------- 初始化 ----------
  async function init() {
    bindEvents();
    const result = await api.loadSiteData();
    state.siteData = result.data;
    renderAll();
    await refreshAlbums(false);
  }

  function renderAll() {
    renderBasicInfo();
    renderCountdownAndStats();
    renderAnnouncements();
    renderContactBook();
    renderTimetable();
    renderCalendar();
    renderAboutAndHonors();
    renderResources();
  }

  // ---------- 基本資訊與導覽 ----------
  function renderBasicInfo() {
    const s = state.siteData.settings;
    const driveUrl = api.buildDriveFolderUrl(s.driveFolderId) || s.driveFolderUrl;

    document.title = `${s.className} | ${s.schoolName}`;
    setText('nav-class-name', s.className);
    setText('nav-school-sub', `${s.schoolName} ・ ${s.academicYear}`);
    setText('hero-school-year', `${s.schoolName} ・ ${s.academicYear}`);
    setText('hero-class-name', s.className);
    setText('hero-motto', s.motto);
    setText('footer-title', `${s.schoolName} ${s.className}`);

    const marqueeBar = document.getElementById('marquee-bar');
    if (s.showMarquee && s.marquee) {
      marqueeBar.classList.remove('hidden');
      setText('marquee-text', s.marquee);
    } else {
      marqueeBar.classList.add('hidden');
    }

    ['hero-drive-link', 'banner-drive-open', 'embed-open-drive', 'footer-drive-link'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.href = driveUrl;
    });
  }

  // ---------- 倒數與數據看板 ----------
  function renderCountdownAndStats() {
    const d = state.siteData;
    setText('stat-announcements', (d.announcements || []).length);
    const latestCb = (d.contactBooks || [])[0];
    setText('stat-homework', latestCb ? (latestCb.items || []).length : 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = (d.events || [])
      .map((ev) => ({ ...ev, ts: new Date(ev.date + 'T00:00:00').getTime() }))
      .filter((ev) => !isNaN(ev.ts) && ev.ts >= today.getTime())
      .sort((a, b) => a.ts - b.ts);

    if (upcoming.length > 0) {
      const next = upcoming[0];
      const diffDays = Math.ceil((next.ts - today.getTime()) / (1000 * 60 * 60 * 24));
      setText('countdown-title', `${next.title}（${next.date}）`);
      setText('countdown-num', diffDays === 0 ? '今天' : diffDays);
    } else {
      setText('countdown-title', '目前無待辦倒數活動');
      setText('countdown-num', '—');
    }
  }

  // ---------- 最新公告 ----------
  function getCategoryTagClass(cat) {
    if (cat === '重要通知') return 'tag-important';
    if (cat === '班級活動') return 'tag-activity';
    if (cat === '考試資訊') return 'tag-exam';
    return 'tag-class';
  }

  function renderAnnouncements() {
    const list = state.siteData.announcements || [];
    const categories = ['全部', '重要通知', '考試資訊', '班級活動', '班務宣導'];

    const filterEl = document.getElementById('announcement-filters');
    filterEl.innerHTML = categories
      .map(
        (cat) =>
          `<button class="pill-btn ${state.annFilter === cat ? 'active' : ''}" data-cat="${esc(cat)}">${esc(cat)}</button>`
      )
      .join('');

    filterEl.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.annFilter = btn.dataset.cat;
        renderAnnouncements();
      });
    });

    const filtered = list
      .filter((item) => state.annFilter === '全部' || item.category === state.annFilter)
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b.date || '').localeCompare(a.date || '');
      });

    const listEl = document.getElementById('announcement-list');
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><div class="empty-emoji">📭</div>此分類目前沒有公告</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map(
        (ann) => `
      <article class="announcement-item ${ann.pinned ? 'pinned' : ''}" data-ann-id="${esc(ann.id)}">
        <div class="ann-meta">
          ${ann.pinned ? '<span class="tag tag-pin">📌 置頂</span>' : ''}
          <span class="tag ${getCategoryTagClass(ann.category)}">${esc(ann.category || '公告')}</span>
          <span class="ann-date">${esc(ann.date)}</span>
        </div>
        <h3 class="ann-title">${esc(ann.title)}</h3>
        <p class="ann-excerpt">${esc(ann.content)}</p>
      </article>`
      )
      .join('');

    listEl.querySelectorAll('.announcement-item').forEach((el) => {
      el.addEventListener('click', () => {
        const ann = list.find((a) => a.id === el.dataset.annId);
        if (ann) openAnnouncementModal(ann);
      });
    });
  }

  function openAnnouncementModal(ann) {
    const metaEl = document.getElementById('modal-ann-meta');
    metaEl.innerHTML = `
      ${ann.pinned ? '<span class="tag tag-pin">📌 置頂</span>' : ''}
      <span class="tag ${getCategoryTagClass(ann.category)}">${esc(ann.category || '公告')}</span>
      <span class="ann-date">${esc(ann.date)}</span>
    `;
    setText('modal-ann-title', ann.title);
    setText('modal-ann-content', ann.content);
    document.getElementById('announcement-modal').classList.add('open');
  }

  // ---------- 電子聯絡簿 ----------
  function getCheckedHwMap() {
    try {
      return JSON.parse(localStorage.getItem('class_site_hw_checks_v1') || '{}');
    } catch {
      return {};
    }
  }

  function saveCheckedHwMap(map) {
    localStorage.setItem('class_site_hw_checks_v1', JSON.stringify(map));
  }

  function renderContactBook(selectedId) {
    const books = (state.siteData.contactBooks || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const select = document.getElementById('cb-date-select');
    const listEl = document.getElementById('homework-list');

    if (books.length === 0) {
      select.innerHTML = '<option>尚無聯絡簿</option>';
      listEl.innerHTML = '<li class="empty-state">尚未新增今日聯絡簿</li>';
      setText('contact-note-text', '無特別事項');
      setText('cb-progress-text', '已完成 0 / 0 項');
      return;
    }

    select.innerHTML = books
      .map((b) => `<option value="${esc(b.id)}">${esc(b.date)}</option>`)
      .join('');

    const current = books.find((b) => b.id === selectedId) || books[0];
    select.value = current.id;

    const checks = getCheckedHwMap();
    const items = current.items || [];

    const updateProgress = () => {
      const done = items.filter((_, idx) => checks[`${current.id}_${idx}`]).length;
      setText('cb-progress-text', `已完成 ${done} / ${items.length} 項`);
    };

    listEl.innerHTML = items
      .map((item, idx) => {
        const key = `${current.id}_${idx}`;
        const checked = Boolean(checks[key]);
        return `
        <li class="homework-item ${checked ? 'checked' : ''}">
          <input type="checkbox" class="hw-checkbox" data-key="${esc(key)}" ${checked ? 'checked' : ''} />
          <div class="hw-text">
            ${item.subject ? `<span class="hw-subject">${esc(item.subject)}</span>` : ''}
            <span>${esc(item.text)}</span>
          </div>
        </li>`;
      })
      .join('');

    listEl.querySelectorAll('.hw-checkbox').forEach((cb) => {
      cb.addEventListener('change', () => {
        const map = getCheckedHwMap();
        map[cb.dataset.key] = cb.checked;
        saveCheckedHwMap(map);
        cb.closest('.homework-item').classList.toggle('checked', cb.checked);
        const done = items.filter((_, idx) => map[`${current.id}_${idx}`]).length;
        setText('cb-progress-text', `已完成 ${done} / ${items.length} 項`);
      });
    });

    updateProgress();
    setText('contact-note-text', current.note || '今天沒有特別交代事項，記得早點休息喔！');
  }

  // ---------- Google Drive 相簿 ----------
  async function refreshAlbums(forceRefresh) {
    const grid = document.getElementById('album-grid');
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="loading-spinner"></div>正在讀取 Google Drive 相簿...</div>`;

    try {
      const result = await api.loadAlbums(state.siteData, { forceRefresh, includeHidden: false });
      state.albums = result.albums || [];
      state.albumSource = result.mode;
      setText('stat-albums', state.albums.length);

      const dot = document.getElementById('drive-status-dot');
      const txt = document.getElementById('drive-status-text');
      const iframe = document.getElementById('drive-embed-iframe');
      const embedUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(result.folderId)}#grid`;
      if (iframe && iframe.dataset.loadedUrl !== embedUrl) {
        iframe.src = embedUrl;
        iframe.dataset.loadedUrl = embedUrl;
      }

      if (result.mode === 'cloud') {
        dot.classList.add('connected');
        txt.innerHTML = `已即時連動 Google Drive 雲端資料夾 <strong>${esc(result.folderName || result.folderId)}</strong>（共 ${state.albums.length} 本相簿）`;
      } else {
        dot.classList.remove('connected');
        txt.innerHTML = `目前為範例相簿預覽模式；可點右上角「<strong>直接預覽雲端資料夾</strong>」查看您的 Drive，或在後台貼上 GAS 網址啟用完整自訂相簿與上傳！`;
      }

      renderAlbumGrid();
    } catch (err) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-emoji">⚠️</div>讀取雲端相簿失敗：${esc(err.message)}<br><small>請檢查後台的 GAS 網址與資料夾分享權限。</small></div>`;
    }
  }

  function setAlbumViewMode(mode) {
    state.albumMode = mode;
    const isGallery = mode === 'gallery';
    document.getElementById('album-gallery-view').style.display = isGallery ? 'block' : 'none';
    document.getElementById('album-embed-view').style.display = isGallery ? 'none' : 'block';
    document.getElementById('btn-mode-gallery').className = isGallery ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
    document.getElementById('btn-mode-drive-embed').className = !isGallery ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
  }

  function renderAlbumGrid() {
    const grid = document.getElementById('album-grid');
    document.getElementById('album-list-container').style.display = 'block';
    document.getElementById('album-detail-container').style.display = 'none';
    state.activeAlbum = null;

    if (state.albums.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-emoji">📷</div>雲端資料夾中目前尚無公開相片，請在 Google Drive 放入照片或從老師後台上傳！</div>`;
      return;
    }

    grid.innerHTML = state.albums
      .map((alb) => {
        const count = (alb.photos || []).length;
        const fallbackCover = window.ClassSite.makeDemoPhoto(alb.name, `${count} 張相片`, '#2D8A6B', '#4EB08E', '📷');
        return `
        <article class="album-card" data-album-id="${esc(alb.id)}">
          <div class="album-cover-wrap">
            <img src="${esc(alb.coverUrl || fallbackCover)}" alt="${esc(alb.name)}" loading="lazy"
                 onerror="this.onerror=null; this.src='${fallbackCover}';" />
            <span class="album-count-badge">📷 ${count} 張</span>
          </div>
          <div class="album-body">
            <div class="album-date">${esc(alb.date || '班級相簿')}</div>
            <h3 class="album-title">${esc(alb.name)}</h3>
            <p class="album-desc">${esc(alb.description || '點擊進入欣賞精彩活動瞬間')}</p>
          </div>
        </article>`;
      })
      .join('');

    grid.querySelectorAll('.album-card').forEach((card) => {
      card.addEventListener('click', () => {
        const alb = state.albums.find((a) => a.id === card.dataset.albumId);
        if (alb) openAlbumDetail(alb);
      });
    });
  }

  function openAlbumDetail(album) {
    state.activeAlbum = album;
    document.getElementById('album-list-container').style.display = 'none';
    document.getElementById('album-detail-container').style.display = 'block';

    setText('detail-album-title', album.name);
    setText('detail-album-meta', `${album.date || ''} ・ 共 ${(album.photos || []).length} 張相片 ${album.description ? '・ ' + album.description : ''}`);

    const grid = document.getElementById('photo-grid');
    const photos = album.photos || [];
    if (photos.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-emoji">🖼️</div>這本相簿還沒有照片，歡迎從後台上傳！</div>`;
      return;
    }

    grid.innerHTML = photos
      .map(
        (p, idx) => `
      <div class="photo-tile" data-idx="${idx}">
        <img src="${esc(p.thumbUrl || p.fullUrl)}" alt="${esc(p.name)}" loading="lazy"
             onerror="if(this.dataset.fb!=='1' && '${esc(p.lh3Url || '')}'){this.dataset.fb='1'; this.src='${esc(p.lh3Url || '')}';}" />
        <div class="photo-caption-bar">${esc(p.name)}</div>
      </div>`
      )
      .join('');

    grid.querySelectorAll('.photo-tile').forEach((tile) => {
      tile.addEventListener('click', () => openLightbox(Number(tile.dataset.idx)));
    });
  }

  // ---------- 燈箱 ----------
  function openLightbox(index) {
    if (!state.activeAlbum || !state.activeAlbum.photos || state.activeAlbum.photos.length === 0) return;
    state.lightboxIndex = index;
    updateLightbox();
    document.getElementById('photo-lightbox').classList.add('open');
  }

  function updateLightbox() {
    const photos = state.activeAlbum.photos;
    const total = photos.length;
    state.lightboxIndex = ((state.lightboxIndex % total) + total) % total;
    const photo = photos[state.lightboxIndex];

    const img = document.getElementById('lb-img');
    img.dataset.fb = '';
    img.onerror = function () {
      if (this.dataset.fb !== '1' && photo.lh3Url) {
        this.dataset.fb = '1';
        this.src = photo.lh3Url;
      } else if (this.dataset.fb !== '2' && photo.thumbUrl) {
        this.dataset.fb = '2';
        this.src = photo.thumbUrl;
      }
    };
    img.src = photo.fullUrl || photo.thumbUrl;
    img.alt = photo.name;

    setText('lb-counter', `${state.lightboxIndex + 1} / ${total}`);
    setText('lb-caption', `${photo.name}${photo.date ? ' ・ ' + photo.date : ''}`);
    const driveBtn = document.getElementById('lb-open-drive');
    driveBtn.href = photo.driveUrl || photo.fullUrl || '#';
  }

  function closeLightbox() {
    stopSlideshow();
    document.getElementById('photo-lightbox').classList.remove('open');
  }

  function toggleSlideshow() {
    if (state.slideshowTimer) {
      stopSlideshow();
    } else {
      setText('lb-slideshow', '⏸ 暫停播放');
      state.slideshowTimer = setInterval(() => {
        state.lightboxIndex++;
        updateLightbox();
      }, 3200);
    }
  }

  function stopSlideshow() {
    if (state.slideshowTimer) {
      clearInterval(state.slideshowTimer);
      state.slideshowTimer = null;
    }
    setText('lb-slideshow', '▶ 自動播放');
  }

  // ---------- 週課表 ----------
  function getSubjectClass(name) {
    if (!name) return '';
    if (/國語|國文|閱讀|寫作|本土/.test(name)) return 'subj-chinese';
    if (/數學/.test(name)) return 'subj-math';
    if (/英/.test(name)) return 'subj-english';
    if (/自然|科學|理化|生物|電腦|資訊/.test(name)) return 'subj-science';
    if (/社會|歷史|地理|公民|生活/.test(name)) return 'subj-social';
    if (/美勞|藝術|音樂|視覺/.test(name)) return 'subj-art';
    if (/體育|健體|健康/.test(name)) return 'subj-pe';
    return 'subj-other';
  }

  function renderTimetable() {
    const tt = state.siteData.timetable;
    const table = document.getElementById('timetable');
    const dayNames = ['星期一', '星期二', '星期三', '星期四', '星期五'];
    const todayDow = new Date().getDay(); // 1..5 for Mon..Fri

    let html = '<thead><tr><th>節次</th>';
    dayNames.forEach((d, idx) => {
      const isToday = todayDow === idx + 1;
      html += `<th class="${isToday ? 'today-col' : ''}">${d}${isToday ? ' ★' : ''}</th>`;
    });
    html += '</tr></thead><tbody>';

    (tt.periods || []).forEach((p, pIdx) => {
      html += `<tr><td class="period-cell"><strong>${esc(p.label)}</strong><br>${esc(p.time)}</td>`;
      for (let dIdx = 0; dIdx < 5; dIdx++) {
        const subj = (tt.days[dIdx] && tt.days[dIdx][pIdx]) || '';
        const isToday = todayDow === dIdx + 1;
        html += `<td class="${isToday ? 'today-col' : ''}">
          ${subj ? `<span class="subject-chip ${getSubjectClass(subj)}">${esc(subj)}</span>` : '<span style="color:#CCC;">—</span>'}
        </td>`;
      }
      html += '</tr>';
    });

    html += '</tbody>';
    table.innerHTML = html;
  }

  // ---------- 行事曆 ----------
  function renderCalendar() {
    const year = state.calYear;
    const month = state.calMonth;
    setText('cal-month-title', `${year} 年 ${month + 1} 月`);

    const events = state.siteData.events || [];
    const eventDateMap = {};
    events.forEach((ev) => {
      eventDateMap[ev.date] = eventDateMap[ev.date] || [];
      eventDateMap[ev.date].push(ev);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = new Date().toISOString().slice(0, 10);

    const dows = ['日', '一', '二', '三', '四', '五', '六'];
    let gridHtml = dows.map((d) => `<div class="cal-dow">${d}</div>`).join('');

    for (let i = 0; i < firstDay; i++) {
      gridHtml += '<div class="cal-day empty"></div>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvents = eventDateMap[dateStr] || [];
      const isToday = dateStr === todayStr;
      const cls = ['cal-day', isToday ? 'today' : '', dayEvents.length ? 'has-event' : ''].join(' ');
      const titleAttr = dayEvents.map((e) => e.title).join(' / ');
      gridHtml += `<div class="${cls}" title="${esc(titleAttr)}">${day}${dayEvents.length ? '<span class="cal-dot"></span>' : ''}</div>`;
    }

    document.getElementById('calendar-grid').innerHTML = gridHtml;

    // 活動清單（依日期排序）
    const sorted = events.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const listEl = document.getElementById('event-list');
    if (sorted.length === 0) {
      listEl.innerHTML = `<div class="empty-state">尚未登錄班級日程</div>`;
      return;
    }

    listEl.innerHTML = sorted
      .map((ev) => {
        const parts = (ev.date || '0000-01-01').split('-');
        const mStr = `${Number(parts[1])}月`;
        const dStr = Number(parts[2]);
        return `
        <div class="event-item">
          <div class="event-date-box"><span>${mStr}</span><strong>${dStr}</strong></div>
          <div class="event-info">
            <h4>${esc(ev.title)}</h4>
            <p>${esc(ev.description || ev.type || '')}</p>
          </div>
        </div>`;
      })
      .join('');
  }

  // ---------- 班級介紹、幹部、榮譽榜 ----------
  function renderAboutAndHonors() {
    const s = state.siteData.settings;
    setText('teacher-avatar', s.teacherAvatarEmoji || '👩‍🏫');
    setText('teacher-name', s.teacherName);
    setText('teacher-role', s.teacherTitle || '班級導師');
    setText('teacher-message', s.teacherMessage);
    const emailEl = document.getElementById('teacher-email');
    emailEl.innerHTML = s.teacherEmail ? `✉️ 聯絡信箱：<a href="mailto:${esc(s.teacherEmail)}">${esc(s.teacherEmail)}</a>` : '';

    const officers = state.siteData.officers || [];
    document.getElementById('officers-grid').innerHTML = officers.length
      ? officers
          .map(
            (o) => `
          <div class="officer-chip">
            <div class="officer-role">${esc(o.role)}</div>
            <div class="officer-name">${esc(o.name)}</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">尚未設定幹部名單</div>';

    const honors = (state.siteData.honors || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    document.getElementById('honor-list').innerHTML = honors.length
      ? honors
          .map(
            (h) => `
          <div class="honor-item">
            <div class="honor-medal">${esc(h.badge || '🌟')}</div>
            <div class="honor-info">
              <h4><span class="tag tag-activity" style="margin-right:6px;">${esc(h.category || '榮譽')}</span>${esc(h.student)}</h4>
              <p>${esc(h.title)}</p>
            </div>
            <div class="honor-date">${esc(h.date || '')}</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state"><div class="empty-emoji">🌟</div>期待大家精彩的表現！</div>';
  }

  // ---------- 學習資源 ----------
  function renderResources() {
    const list = state.siteData.resources || [];
    const cats = ['全部', '學習單', '考前複習', '班級表單', '線上資源'];

    const filterEl = document.getElementById('resource-filters');
    filterEl.innerHTML = cats
      .map((c) => `<button class="pill-btn ${state.resFilter === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`)
      .join('');

    filterEl.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.resFilter = btn.dataset.cat;
        renderResources();
      });
    });

    const filtered = list.filter((r) => state.resFilter === '全部' || r.category === state.resFilter);
    const grid = document.getElementById('resource-grid');
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-emoji">📂</div>此分類尚無學習資源</div>`;
      return;
    }

    const iconFor = (cat) => {
      if (cat === '考前複習') return '📘';
      if (cat === '學習單') return '📝';
      if (cat === '班級表單') return '📋';
      return '🌐';
    };

    grid.innerHTML = filtered
      .map(
        (r) => `
      <article class="resource-card">
        <div class="res-top">
          <div class="res-icon">${iconFor(r.category)}</div>
          <span class="tag tag-class">${esc(r.category || '資源')}</span>
        </div>
        <h3 class="res-title">${esc(r.title)}</h3>
        <p class="res-desc">${esc(r.description || '')}</p>
        <div class="res-footer">
          <span>${esc(r.type || '檔案')} ・ ${esc(r.date || '')}</span>
          <a href="${esc(r.url || '#')}" target="_blank" rel="noopener" class="btn btn-soft btn-sm">前往 / 下載 ↗</a>
        </div>
      </article>`
      )
      .join('');
  }

  // ---------- 事件綁定 ----------
  function bindEvents() {
    // 手機導覽選單
    const menuBtn = document.getElementById('mobile-menu-btn');
    const navLinks = document.getElementById('nav-links');
    menuBtn.addEventListener('click', () => navLinks.classList.toggle('open'));
    navLinks.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => navLinks.classList.remove('open'));
    });

    // 聯絡簿切換日期
    document.getElementById('cb-date-select').addEventListener('change', (e) => {
      renderContactBook(e.target.value);
    });

    // 相簿檢視模式切換
    document.getElementById('btn-mode-gallery').addEventListener('click', () => setAlbumViewMode('gallery'));
    document.getElementById('btn-mode-drive-embed').addEventListener('click', () => setAlbumViewMode('embed'));
    document.getElementById('btn-refresh-albums').addEventListener('click', async () => {
      api.showToast('正在重新同步相簿...');
      await refreshAlbums(true);
      api.showToast('相簿已更新！');
    });
    document.getElementById('btn-back-albums').addEventListener('click', renderAlbumGrid);
    document.getElementById('btn-start-slideshow').addEventListener('click', () => {
      openLightbox(0);
      toggleSlideshow();
    });

    // 月曆上下月
    document.getElementById('cal-prev').addEventListener('click', () => {
      state.calMonth--;
      if (state.calMonth < 0) {
        state.calMonth = 11;
        state.calYear--;
      }
      renderCalendar();
    });
    document.getElementById('cal-next').addEventListener('click', () => {
      state.calMonth++;
      if (state.calMonth > 11) {
        state.calMonth = 0;
        state.calYear++;
      }
      renderCalendar();
    });

    // 公告彈窗關閉
    const annModal = document.getElementById('announcement-modal');
    document.getElementById('modal-close-btn').addEventListener('click', () => annModal.classList.remove('open'));
    annModal.addEventListener('click', (e) => {
      if (e.target === annModal) annModal.classList.remove('open');
    });

    // 燈箱控制
    document.getElementById('lb-close').addEventListener('click', closeLightbox);
    document.getElementById('lb-prev').addEventListener('click', () => {
      state.lightboxIndex--;
      updateLightbox();
    });
    document.getElementById('lb-next').addEventListener('click', () => {
      state.lightboxIndex++;
      updateLightbox();
    });
    document.getElementById('lb-slideshow').addEventListener('click', toggleSlideshow);
    document.getElementById('photo-lightbox').addEventListener('click', (e) => {
      if (e.target.id === 'photo-lightbox') closeLightbox();
    });

    document.addEventListener('keydown', (e) => {
      const lbOpen = document.getElementById('photo-lightbox').classList.contains('open');
      if (lbOpen) {
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') {
          state.lightboxIndex--;
          updateLightbox();
        }
        if (e.key === 'ArrowRight') {
          state.lightboxIndex++;
          updateLightbox();
        }
      } else if (e.key === 'Escape') {
        annModal.classList.remove('open');
      }
    });
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text ?? '';
  }

  document.addEventListener('DOMContentLoaded', init);
})();
