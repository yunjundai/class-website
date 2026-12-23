/* =========================================================
   資料存取與 Google Apps Script (GAS) 串接層
   支援雙模式：
   1. 雲端 GAS 模式：透過 Google Apps Script 讀寫 Google Sheets & Google Drive
   2. 本機模式：使用瀏覽器 localStorage 儲存，可立即體驗並匯出/匯入 JSON
   ========================================================= */

window.ClassSite = window.ClassSite || {};

(function () {
  const STORAGE_DATA_KEY = 'class_site_data_v1';
  const STORAGE_GAS_URL_KEY = 'class_site_gas_url_v1';
  const STORAGE_PASS_HASH_KEY = 'class_site_local_pass_hash_v1';
  const STORAGE_TOKEN_KEY = 'class_site_admin_token_v1';
  const STORAGE_ALBUM_CACHE_KEY = 'class_site_album_cache_v1';

  const DEFAULT_LOCAL_PASS = 'admin1234';

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 從各種 Google Drive 資料夾網址或純 ID 擷取 Folder ID
  function extractDriveFolderId(input) {
    if (!input) return '';
    const trimmed = input.trim();
    const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
    if (match) return match[1];
    const idParam = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (idParam) return idParam[1];
    if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
    return trimmed;
  }

  function buildDriveFolderUrl(folderId) {
    const id = extractDriveFolderId(folderId);
    if (!id) return '';
    return `https://drive.google.com/drive/folders/${id}?usp=sharing`;
  }

  function getGasUrl() {
    const saved = localStorage.getItem(STORAGE_GAS_URL_KEY);
    if (saved !== null) return saved.trim();
    return (window.ClassSite.DEFAULT_CONFIG.gasWebAppUrl || '').trim();
  }

  function setGasUrl(url) {
    const cleaned = (url || '').trim();
    localStorage.setItem(STORAGE_GAS_URL_KEY, cleaned);
    clearAlbumCache();
  }

  function isCloudMode() {
    return /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(getGasUrl());
  }

  function getAuthToken() {
    return sessionStorage.getItem(STORAGE_TOKEN_KEY) || '';
  }

  function setAuthToken(token) {
    if (token) {
      sessionStorage.setItem(STORAGE_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(STORAGE_TOKEN_KEY);
    }
  }

  // SHA-256 雜湊（本機模式密碼保護；fallback 給無 crypto.subtle 的不安全情境）
  async function sha256(text) {
    if (window.crypto && window.crypto.subtle) {
      const buf = new TextEncoder().encode(text);
      const hashBuf = await window.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    // 簡易穩定 fallback（僅用於 file:// 無 WebCrypto 時）
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return 'fallback_' + (h >>> 0).toString(16);
  }

  function getLocalSiteData() {
    const defaults = window.ClassSite.getDefaultSiteData();
    try {
      const raw = localStorage.getItem(STORAGE_DATA_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        settings: { ...defaults.settings, ...(parsed.settings || {}) },
        timetable: parsed.timetable || defaults.timetable,
        albumMeta: parsed.albumMeta || {}
      };
    } catch (err) {
      console.warn('讀取本機資料失敗，使用預設資料', err);
      return defaults;
    }
  }

  function saveLocalSiteData(data) {
    localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(data));
  }

  // GAS GET 呼叫
  async function gasGet(params) {
    const base = getGasUrl();
    if (!base) throw new Error('尚未設定 Google Apps Script 網址');
    const url = new URL(base);
    Object.keys(params || {}).forEach((k) => {
      if (params[k] !== undefined && params[k] !== null) {
        url.searchParams.set(k, params[k]);
      }
    });
    const res = await fetch(url.toString(), { method: 'GET' });
    if (!res.ok) throw new Error(`連線失敗 (HTTP ${res.status})`);
    const json = await res.json();
    if (json && json.ok === false) {
      throw new Error(json.error || 'GAS 回傳錯誤');
    }
    return json;
  }

  // GAS POST 呼叫（使用 text/plain 避開 CORS preflight）
  async function gasPost(payload) {
    const base = getGasUrl();
    if (!base) throw new Error('尚未設定 Google Apps Script 網址');
    const res = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`連線失敗 (HTTP ${res.status})`);
    const json = await res.json();
    if (json && json.ok === false) {
      throw new Error(json.error || 'GAS 處理失敗');
    }
    return json;
  }

  // 載入網站完整資料
  async function loadSiteData() {
    const localData = getLocalSiteData();
    if (!isCloudMode()) {
      return { data: localData, source: 'local' };
    }
    try {
      const res = await gasGet({ action: 'getSiteData' });
      if (res && res.data) {
        const defaults = window.ClassSite.getDefaultSiteData();
        const merged = {
          ...defaults,
          ...res.data,
          settings: { ...defaults.settings, ...(res.data.settings || {}) },
          albumMeta: res.data.albumMeta || {}
        };
        saveLocalSiteData(merged);
        return { data: merged, source: 'cloud' };
      }
    } catch (err) {
      console.warn('雲端資料讀取失敗，改用本機快取：', err);
    }
    return { data: localData, source: 'local-fallback' };
  }

  // 儲存網站完整資料
  async function saveSiteData(data) {
    saveLocalSiteData(data);
    if (!isCloudMode()) {
      return { ok: true, mode: 'local' };
    }
    const token = getAuthToken();
    const res = await gasPost({
      action: 'saveSiteData',
      token,
      data
    });
    return { ok: true, mode: 'cloud', res };
  }

  // 快取管理
  function clearAlbumCache() {
    sessionStorage.removeItem(STORAGE_ALBUM_CACHE_KEY);
  }

  // 套用管理員對相簿的自訂設定（隱藏、自訂標題、描述、封面）
  function applyAlbumMeta(albums, albumMeta, includeHidden) {
    const metaMap = albumMeta || {};
    return (albums || [])
      .map((alb) => {
        const meta = metaMap[alb.id] || {};
        const photos = alb.photos || [];
        let coverUrl = alb.coverUrl || (photos[0] ? photos[0].thumbUrl : '');
        if (meta.coverPhotoId) {
          const found = photos.find((p) => p.id === meta.coverPhotoId);
          if (found) coverUrl = found.thumbUrl;
        }
        return {
          ...alb,
          originalName: alb.name,
          name: meta.customTitle || alb.name,
          description: meta.customDesc !== undefined && meta.customDesc !== '' ? meta.customDesc : (alb.description || ''),
          hidden: Boolean(meta.hidden),
          coverPhotoId: meta.coverPhotoId || '',
          coverUrl
        };
      })
      .filter((alb) => includeHidden || !alb.hidden);
  }

  // 取得相簿清單（雲端模式從 Google Drive 讀取；本機模式回傳範例／本機測試相簿）
  async function loadAlbums(siteData, options) {
    const opts = options || {};
    const folderId = extractDriveFolderId(
      (siteData && siteData.settings && siteData.settings.driveFolderId) ||
      window.ClassSite.DEFAULT_CONFIG.driveFolderId
    );

    if (!isCloudMode()) {
      const demo = (siteData && siteData.demoAlbums) || window.ClassSite.getDefaultSiteData().demoAlbums;
      return {
        mode: 'demo',
        folderId,
        albums: applyAlbumMeta(demo, siteData && siteData.albumMeta, opts.includeHidden)
      };
    }

    if (!opts.forceRefresh) {
      try {
        const cached = sessionStorage.getItem(STORAGE_ALBUM_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed.folderId === folderId && Date.now() - parsed.ts < 5 * 60 * 1000) {
            return {
              mode: 'cloud',
              folderId,
              folderName: parsed.folderName,
              albums: applyAlbumMeta(parsed.albums, siteData && siteData.albumMeta, opts.includeHidden)
            };
          }
        }
      } catch (e) {}
    }

    const res = await gasGet({ action: 'getAlbums', folderId });
    const rawAlbums = res.albums || [];
    sessionStorage.setItem(
      STORAGE_ALBUM_CACHE_KEY,
      JSON.stringify({
        folderId,
        folderName: res.folderName || '',
        albums: rawAlbums,
        ts: Date.now()
      })
    );

    return {
      mode: 'cloud',
      folderId,
      folderName: res.folderName || '',
      albums: applyAlbumMeta(rawAlbums, siteData && siteData.albumMeta, opts.includeHidden)
    };
  }

  // 驗證管理員登入
  async function loginAdmin(password) {
    if (!password) throw new Error('請輸入管理員密碼');
    if (isCloudMode()) {
      const res = await gasPost({ action: 'login', password });
      setAuthToken(res.token);
      return { ok: true, mode: 'cloud' };
    }
    let storedHash = localStorage.getItem(STORAGE_PASS_HASH_KEY);
    if (!storedHash) {
      storedHash = await sha256(DEFAULT_LOCAL_PASS);
      localStorage.setItem(STORAGE_PASS_HASH_KEY, storedHash);
    }
    const inputHash = await sha256(password);
    if (inputHash !== storedHash) {
      throw new Error('密碼錯誤，請重新輸入（預設密碼為 admin1234）');
    }
    setAuthToken('local-session-' + Date.now());
    return { ok: true, mode: 'local' };
  }

  async function changeAdminPassword(oldPassword, newPassword) {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('新密碼長度至少需 6 個字元');
    }
    if (isCloudMode()) {
      const res = await gasPost({
        action: 'changePassword',
        token: getAuthToken(),
        oldPassword,
        newPassword
      });
      return res;
    }
    const storedHash = localStorage.getItem(STORAGE_PASS_HASH_KEY) || (await sha256(DEFAULT_LOCAL_PASS));
    const oldHash = await sha256(oldPassword);
    if (oldHash !== storedHash) {
      throw new Error('目前的密碼不正確');
    }
    const newHash = await sha256(newPassword);
    localStorage.setItem(STORAGE_PASS_HASH_KEY, newHash);
    return { ok: true };
  }

  // 測試 GAS 連線
  async function pingGas(folderId) {
    return gasGet({
      action: 'ping',
      folderId: extractDriveFolderId(folderId || window.ClassSite.DEFAULT_CONFIG.driveFolderId)
    });
  }

  // 在 Google Drive 建立子相簿（本機模式則建立於 demoAlbums）
  async function createAlbumFolder(siteData, albumName, description) {
    const cleanName = (albumName || '').trim();
    if (!cleanName) throw new Error('請輸入相簿名稱');

    if (isCloudMode()) {
      const parentFolderId = extractDriveFolderId(siteData.settings.driveFolderId);
      const res = await gasPost({
        action: 'createAlbum',
        token: getAuthToken(),
        parentFolderId,
        name: cleanName,
        description: description || ''
      });
      clearAlbumCache();
      return res.album;
    }

    const newAlb = {
      id: 'local-album-' + Date.now(),
      name: cleanName,
      description: description || '',
      date: new Date().toISOString().slice(0, 10),
      coverUrl: window.ClassSite.makeDemoPhoto(cleanName, '新建立的相簿', '#2D8A6B', '#F4AD3D', '📷'),
      photos: []
    };
    siteData.demoAlbums = [newAlb, ...(siteData.demoAlbums || [])];
    saveLocalSiteData(siteData);
    return newAlb;
  }

  // 壓縮圖片並轉為 Base64（避免超大手機原圖導致上傳超時）
  function compressImageToBase64(file, maxWidth, quality) {
    const maxW = maxWidth || 1600;
    const q = quality || 0.84;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('讀取圖片檔案失敗'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('不支援的圖片格式'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxW) {
            h = Math.round((h * maxW) / w);
            w = maxW;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(mimeType, q);
          const base64 = dataUrl.split(',')[1];
          resolve({ dataUrl, base64, mimeType });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // 上傳單張照片到 Google Drive 相簿（本機模式則加入 demoAlbums 供即時預覽）
  async function uploadPhoto(siteData, targetAlbumId, file, caption) {
    const compressed = await compressImageToBase64(file, 1600, 0.84);
    const displayName = (caption || '').trim() || file.name.replace(/\.[^.]+$/, '');

    if (isCloudMode()) {
      const folderId = targetAlbumId || extractDriveFolderId(siteData.settings.driveFolderId);
      const res = await gasPost({
        action: 'uploadPhoto',
        token: getAuthToken(),
        folderId,
        fileName: file.name,
        caption: displayName,
        mimeType: compressed.mimeType,
        base64Data: compressed.base64
      });
      clearAlbumCache();
      return res.photo;
    }

    // 本機模式縮小為預覽圖避免超過 localStorage 容量上限
    const localSmall = await compressImageToBase64(file, 800, 0.72);
    const target = (siteData.demoAlbums || []).find((a) => a.id === targetAlbumId) || siteData.demoAlbums[0];
    if (!target) throw new Error('找不到目標相簿');
    const photoObj = {
      id: 'local-photo-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      name: displayName,
      date: new Date().toISOString().slice(0, 10),
      thumbUrl: localSmall.dataUrl,
      fullUrl: localSmall.dataUrl,
      driveUrl: siteData.settings.driveFolderUrl
    };
    target.photos = [photoObj, ...(target.photos || [])];
    target.coverUrl = photoObj.thumbUrl;
    saveLocalSiteData(siteData);
    return photoObj;
  }

  function showToast(message) {
    let el = document.getElementById('global-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'global-toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  window.ClassSite.api = {
    escapeHtml,
    extractDriveFolderId,
    buildDriveFolderUrl,
    getGasUrl,
    setGasUrl,
    isCloudMode,
    getAuthToken,
    setAuthToken,
    getLocalSiteData,
    saveLocalSiteData,
    loadSiteData,
    saveSiteData,
    loadAlbums,
    clearAlbumCache,
    loginAdmin,
    changeAdminPassword,
    pingGas,
    createAlbumFolder,
    uploadPhoto,
    showToast
  };
})();
