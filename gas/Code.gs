/**
 * ============================================================
 * 班級網頁・Google Apps Script (GAS) 免費雲端後端
 * 功能：
 * 1. 讀取您的 Google Drive 資料夾與子資料夾作為班級相簿
 * 2. 從後台直接建立新子相簿、上傳照片至 Google Drive
 * 3. 自動建立 Google Sheets 資料庫儲存公告、聯絡簿、課表、行事曆、榮譽榜、資源與相簿設定
 * 4. 管理員密碼雜湊驗證與登入 Token 管理
 *
 * 使用步驟：
 * 1. 前往 https://script.google.com 建立新專案，將此檔案全部貼上並儲存
 * 2. 點右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 * 3. 執行身分選「我」，誰可以存取選「所有人」，按下部署並完成授權
 * 4. 複製網頁應用程式網址 (https://script.google.com/macros/s/.../exec)
 *    貼到後台「GAS 雲端與安全」以及 js/default-data.js 的 gasWebAppUrl
 * ============================================================
 */

var DEFAULT_DRIVE_FOLDER_ID = '1lzCXvsf6WniowIKYVoZB7E5g9Lq8wl0q';
var DEFAULT_ADMIN_PASSWORD  = 'admin1234';
var PROP_PASSWORD_HASH      = 'CLASS_SITE_ADMIN_PW_HASH';
var PROP_SHEET_ID           = 'CLASS_SITE_DATA_SHEET_ID';
var TOKEN_TTL_SECONDS       = 21600; // 6 小時

// ---------- HTTP GET 入口 ----------
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = params.action || 'ping';

    if (action === 'ping') {
      var fid = params.folderId || DEFAULT_DRIVE_FOLDER_ID;
      var folder = DriveApp.getFolderById(fid);
      var subCount = 0;
      var subIt = folder.getFolders();
      while (subIt.hasNext()) { subIt.next(); subCount++; }
      var rootPhotos = collectImagesInFolder_(folder);
      return jsonResponse_({
        ok: true,
        folderId: fid,
        folderName: folder.getName(),
        subfolderCount: subCount,
        rootPhotoCount: rootPhotos.length
      });
    }

    if (action === 'getSiteData') {
      var data = readSiteDataFromSheet_();
      return jsonResponse_({ ok: true, data: data });
    }

    if (action === 'getAlbums') {
      var folderId = params.folderId || DEFAULT_DRIVE_FOLDER_ID;
      var result = readAlbumsFromDrive_(folderId);
      return jsonResponse_({
        ok: true,
        folderId: folderId,
        folderName: result.folderName,
        albums: result.albums
      });
    }

    return jsonResponse_({ ok: false, error: '未知的 GET 動作: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

// ---------- HTTP POST 入口 ----------
function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = body.action || '';

    if (action === 'login') {
      return handleLogin_(body.password);
    }

    // 以下動作皆需驗證登入 Token
    verifyToken_(body.token);

    if (action === 'changePassword') {
      return handleChangePassword_(body.oldPassword, body.newPassword);
    }

    if (action === 'saveSiteData') {
      writeSiteDataToSheet_(body.data);
      return jsonResponse_({ ok: true, savedAt: new Date().toISOString() });
    }

    if (action === 'createAlbum') {
      var parentId = body.parentFolderId || DEFAULT_DRIVE_FOLDER_ID;
      var parent = DriveApp.getFolderById(parentId);
      var name = String(body.name || '').trim();
      if (!name) throw new Error('請提供相簿名稱');
      var newFolder = parent.createFolder(name);
      if (body.description) {
        newFolder.setDescription(String(body.description));
      }
      try {
        newFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {}
      return jsonResponse_({
        ok: true,
        album: {
          id: newFolder.getId(),
          name: newFolder.getName(),
          description: newFolder.getDescription() || '',
          date: formatDate_(newFolder.getDateCreated()),
          coverUrl: '',
          photos: []
        }
      });
    }

    if (action === 'uploadPhoto') {
      var targetFolderId = body.folderId || DEFAULT_DRIVE_FOLDER_ID;
      var targetFolder = DriveApp.getFolderById(targetFolderId);
      if (!body.base64Data) throw new Error('缺少圖片資料');
      var mimeType = body.mimeType || 'image/jpeg';
      var fileName = body.fileName || ('photo_' + Date.now() + '.jpg');
      var bytes = Utilities.base64Decode(body.base64Data);
      var blob = Utilities.newBlob(bytes, mimeType, fileName);
      var created = targetFolder.createFile(blob);
      if (body.caption) {
        created.setDescription(String(body.caption));
      }
      try {
        created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {}
      return jsonResponse_({
        ok: true,
        photo: fileToPhotoObject_(created)
      });
    }

    if (action === 'deletePhoto') {
      if (!body.fileId) throw new Error('缺少檔案 ID');
      var file = DriveApp.getFileById(body.fileId);
      file.setTrashed(true); // 安全移至垃圾桶，不會永久誤刪
      return jsonResponse_({ ok: true });
    }

    return jsonResponse_({ ok: false, error: '未知的 POST 動作: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

// ---------- Google Drive 相簿讀取 ----------
function readAlbumsFromDrive_(folderId) {
  var rootFolder = DriveApp.getFolderById(folderId);
  var albums = [];

  // 1. 讀取所有子資料夾（每個子資料夾是一本獨立相簿）
  var subFolders = rootFolder.getFolders();
  while (subFolders.hasNext()) {
    var sub = subFolders.next();
    var photos = collectImagesInFolder_(sub);
    albums.push({
      id: sub.getId(),
      name: sub.getName(),
      description: sub.getDescription() || '',
      date: formatDate_(sub.getLastUpdated()),
      coverUrl: photos.length > 0 ? photos[0].thumbUrl : '',
      photos: photos
    });
  }

  // 2. 讀取根資料夾直接存放的圖片（若有，組成一本精選相簿）
  var rootPhotos = collectImagesInFolder_(rootFolder);
  if (rootPhotos.length > 0) {
    albums.unshift({
      id: rootFolder.getId(),
      name: rootFolder.getName() + '（精選相片）',
      description: rootFolder.getDescription() || '雲端資料夾精選班級照片',
      date: formatDate_(rootFolder.getLastUpdated()),
      coverUrl: rootPhotos[0].thumbUrl,
      photos: rootPhotos
    });
  }

  // 依最新更新日期排序
  albums.sort(function (a, b) {
    return (b.date || '').localeCompare(a.date || '');
  });

  return {
    folderName: rootFolder.getName(),
    albums: albums
  };
}

function collectImagesInFolder_(folder) {
  var photos = [];
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    var mime = f.getMimeType() || '';
    if (mime.indexOf('image/') === 0) {
      photos.push(fileToPhotoObject_(f));
    }
  }
  photos.sort(function (a, b) {
    return (b.timestamp || 0) - (a.timestamp || 0);
  });
  return photos;
}

function fileToPhotoObject_(file) {
  var id = file.getId();
  var rawName = file.getName() || '未命名相片';
  var cleanName = file.getDescription() || rawName.replace(/\.[^.]+$/, '');
  var created = file.getDateCreated();
  return {
    id: id,
    name: cleanName,
    fileName: rawName,
    date: formatDate_(created),
    timestamp: created ? created.getTime() : 0,
    thumbUrl: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w600',
    fullUrl: 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1600',
    lh3Url: 'https://lh3.googleusercontent.com/d/' + id + '=w1600',
    driveUrl: 'https://drive.google.com/file/d/' + id + '/view'
  };
}

// ---------- Google Sheets 網站資料庫 ----------
function getOrCreateDataSheet_() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty(PROP_SHEET_ID);
  var ss = null;

  if (sheetId) {
    try {
      ss = SpreadsheetApp.openById(sheetId);
    } catch (e) {
      ss = null;
    }
  }

  if (!ss) {
    ss = SpreadsheetApp.create('班級網頁資料庫（自動建立）');
    props.setProperty(PROP_SHEET_ID, ss.getId());
    var sheet = ss.getSheets()[0];
    sheet.setName('SiteData');
    sheet.appendRow(['key', 'json_value', 'updated_at']);
  }

  var target = ss.getSheetByName('SiteData') || ss.getSheets()[0];
  return target;
}

function readSiteDataFromSheet_() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty(PROP_SHEET_ID)) {
    return null; // 尚未寫入過資料時讓前端使用預設資料
  }
  var sheet = getOrCreateDataSheet_();
  var rows = sheet.getDataRange().getValues();
  if (rows.length <= 1) return null;

  var result = {};
  for (var i = 1; i < rows.length; i++) {
    var k = rows[i][0];
    var v = rows[i][1];
    if (k && v) {
      try {
        result[k] = JSON.parse(v);
      } catch (e) {}
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

function writeSiteDataToSheet_(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('無效的網站資料格式');
  }
  var sheet = getOrCreateDataSheet_();
  sheet.clearContents();
  var now = new Date().toISOString();
  var keys = [
    'settings',
    'announcements',
    'contactBooks',
    'timetable',
    'events',
    'officers',
    'honors',
    'resources',
    'albumMeta'
  ];

  var rows = [['key', 'json_value', 'updated_at']];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (data[k] !== undefined) {
      rows.push([k, JSON.stringify(data[k]), now]);
    }
  }
  sheet.getRange(1, 1, rows.length, 3).setValues(rows);
}

// ---------- 認證與密碼管理 ----------
function getStoredPasswordHash_() {
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty(PROP_PASSWORD_HASH);
  if (!saved) {
    saved = sha256Hex_(DEFAULT_ADMIN_PASSWORD);
    props.setProperty(PROP_PASSWORD_HASH, saved);
  }
  return saved;
}

function handleLogin_(password) {
  if (!password) throw new Error('請輸入管理員密碼');
  var inputHash = sha256Hex_(String(password));
  if (inputHash !== getStoredPasswordHash_()) {
    throw new Error('密碼錯誤，請重新輸入');
  }
  var token = Utilities.getUuid() + '-' + Date.now();
  CacheService.getScriptCache().put('TOKEN_' + token, '1', TOKEN_TTL_SECONDS);
  return jsonResponse_({ ok: true, token: token, expiresIn: TOKEN_TTL_SECONDS });
}

function verifyToken_(token) {
  if (!token) throw new Error('尚未登入或憑證遺失，請重新登入後台');
  var ok = CacheService.getScriptCache().get('TOKEN_' + token);
  if (!ok) throw new Error('登入已逾時，請重新登入後台');
}

function handleChangePassword_(oldPassword, newPassword) {
  if (!newPassword || String(newPassword).length < 6) {
    throw new Error('新密碼至少需 6 個字元');
  }
  if (sha256Hex_(String(oldPassword || '')) !== getStoredPasswordHash_()) {
    throw new Error('目前的密碼不正確');
  }
  PropertiesService.getScriptProperties().setProperty(
    PROP_PASSWORD_HASH,
    sha256Hex_(String(newPassword))
  );
  return jsonResponse_({ ok: true });
}

// ---------- 工具函式 ----------
function sha256Hex_(text) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < raw.length; i++) {
    var b = (raw[i] + 256) % 256;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function formatDate_(d) {
  if (!d) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone() || 'Asia/Taipei', 'yyyy-MM-dd');
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
