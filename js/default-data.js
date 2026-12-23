/* =========================================================
   班級網頁預設設定與範例資料
   - 已預先填入您的 Google Drive 資料夾 ID
   - 支援在未部署 GAS 前立即預覽與操作所有前／後台功能
   ========================================================= */

window.ClassSite = window.ClassSite || {};

// 產生精美的本地 SVG 範例相片（無需外部圖庫，離線也能漂亮呈現）
window.ClassSite.makeDemoPhoto = function (title, subtitle, bg1, bg2, emoji) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560" viewBox="0 0 800 560">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="560" fill="url(#g)"/>
    <circle cx="670" cy="110" r="140" fill="rgba(255,255,255,0.14)"/>
    <circle cx="130" cy="460" r="170" fill="rgba(255,255,255,0.12)"/>
    <rect x="70" y="70" width="660" height="420" rx="28" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.35)" stroke-width="2"/>
    <text x="400" y="245" text-anchor="middle" font-size="92">${emoji}</text>
    <text x="400" y="335" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Sans TC', sans-serif" font-size="36" font-weight="700">${title}</text>
    <text x="400" y="382" text-anchor="middle" fill="rgba(255,255,255,0.92)" font-family="'Noto Sans TC', sans-serif" font-size="22">${subtitle}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
};

window.ClassSite.DEFAULT_CONFIG = {
  // 若已部署 Google Apps Script Web App，可將網址直接貼在此處（或在後台「雲端連線設定」貼上）
  gasWebAppUrl: '',
  // 您的 Google Drive 相簿根資料夾 ID
  driveFolderId: '1lzCXvsf6WniowIKYVoZB7E5g9Lq8wl0q',
  driveFolderUrl: 'https://drive.google.com/drive/folders/1lzCXvsf6WniowIKYVoZB7E5g9Lq8wl0q?usp=sharing'
};

window.ClassSite.getDefaultSiteData = function () {
  const demo = window.ClassSite.makeDemoPhoto;
  const today = new Date();
  const fmt = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const addDays = (n) => {
    const d = new Date(today);
    d.setDate(d.getDate() + n);
    return fmt(d);
  };

  return {
    settings: {
      schoolName: '陽光國民小學',
      className: '五年三班・向日葵樂園',
      academicYear: '115 學年度第一學期',
      motto: '每天進步一點點，一起在快樂中學習、在合作中成長！',
      marquee: '📣 歡迎來到五年三班班級網頁！下週五為校外教學日，請記得攜帶水壺、防曬帽與輕便雨具；相簿區已串聯班級 Google Drive 雲端相簿喔！',
      showMarquee: true,
      teacherName: '林小晴 老師',
      teacherTitle: '班級導師',
      teacherMessage: '親愛的家長與寶貝們大家好！這個網站是屬於我們班的溫馨小天地，我會定期更新每日聯絡簿、重要活動公告，並把孩子們在教室與校園裡的精彩瞬間同步到 Google Drive 班級相簿，歡迎常來逛逛！',
      teacherEmail: 'teacher@school.edu.tw',
      teacherAvatarEmoji: '👩‍🏫',
      driveFolderId: window.ClassSite.DEFAULT_CONFIG.driveFolderId,
      driveFolderUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
    },
    announcements: [
      {
        id: 'ann-1',
        title: '【重要】校外教學行前通知與攜帶物品清單',
        category: '重要通知',
        date: addDays(-1),
        pinned: true,
        content: '各位家長好：\n本班將於下週五舉辦秋季校外教學，請提醒孩子於早上 07:50 前到校集合。\n\n建議攜帶物品：\n1. 雙肩後背包、環保水壺（裝滿開水）\n2. 遮陽帽、輕便雨衣、衛生紙與手帕\n3. 個人常備藥品（若有暈車體質請提前告知導師）\n\n活動照片將於返校後第一時間上傳至 Google Drive 班級相簿與大家分享！'
      },
      {
        id: 'ann-2',
        title: '第二次定期評量考試範圍與複習進度表',
        category: '考試資訊',
        date: addDays(-3),
        pinned: true,
        content: '本次評量範圍如下：\n• 國語：第 5 課 ～ 第 8 課（含統整活動二）\n• 數學：第 4 單元 ～ 第 6 單元\n• 自然：第 2 單元 ～ 第 3 單元\n• 社會：第 3 單元 ～ 第 4 單元\n\n考前重點整理學習單已放在「學習資源下載區」，歡迎自行下載練習。'
      },
      {
        id: 'ann-3',
        title: '班級閱讀存摺「百本小博士」集點活動開跑',
        category: '班級活動',
        date: addDays(-6),
        pinned: false,
        content: '鼓勵孩子養成每日閱讀 20 分鐘的好習慣！每完成 5 本課外讀物並寫下 30 字心得，即可獲得榮譽貼紙一枚，集滿 10 枚將登上本網站「榮譽榜」並頒發小禮物。'
      },
      {
        id: 'ann-4',
        title: '教室整潔與午餐環保餐具提醒',
        category: '班務宣導',
        date: addDays(-9),
        pinned: false,
        content: '請孩子每日記得攜帶環保餐盒、湯匙與潔牙用具，並於回家後確實清洗晾乾。感謝各位家長的配合！'
      }
    ],
    contactBooks: [
      {
        id: 'cb-1',
        date: fmt(today),
        items: [
          { subject: '國語', text: '第八課生字甲本 P.32-34' },
          { subject: '數學', text: '數學習作第 52-53 頁（分數加減應用）' },
          { subject: '英語', text: '聽讀 Unit 3 課文兩遍並請家長簽名' },
          { subject: '閱讀', text: '課外閱讀 20 分鐘，紀錄閱讀存摺' }
        ],
        note: '明天有體育課，記得穿運動服與球鞋，並多帶一條替換毛巾喔！'
      },
      {
        id: 'cb-2',
        date: addDays(-1),
        items: [
          { subject: '國語', text: '第八課預習單＋圈詞一遍' },
          { subject: '數學', text: '課本隨堂練習 P.78 訂正簽名' },
          { subject: '自然', text: '準備觀察植物葉片 2 片帶來學校' }
        ],
        note: '校外教學同意書回條請於本週三前交回。'
      }
    ],
    timetable: {
      periods: [
        { label: '第一節', time: '08:40-09:20' },
        { label: '第二節', time: '09:30-10:10' },
        { label: '第三節', time: '10:30-11:10' },
        { label: '第四節', time: '11:20-12:00' },
        { label: '第五節', time: '13:20-14:00' },
        { label: '第六節', time: '14:10-14:50' },
        { label: '第七節', time: '15:05-15:45' }
      ],
      days: [
        ['國語', '數學', '自然', '自然', '英語', '社會', '閱讀'],
        ['數學', '國語', '體育', '音樂', '美勞', '美勞', '班會'],
        ['國語', '英語', '數學', '社會', '彈性', '社團', ''],
        ['數學', '國語', '電腦', '自然', '社會', '體育', '本土語'],
        ['國語', '數學', '健體', '英語', '綜合', '綜合', '']
      ]
    },
    events: [
      {
        id: 'ev-1',
        date: addDays(5),
        title: '秋季校外教學・自然生態園區',
        type: '活動',
        description: '07:50 教室集合出發，預計 15:30 返校。'
      },
      {
        id: 'ev-2',
        date: addDays(14),
        title: '第二次定期評量（Day 1）',
        type: '考試',
        description: '考試科目：國語、自然、英語。'
      },
      {
        id: 'ev-3',
        date: addDays(15),
        title: '第二次定期評量（Day 2）',
        type: '考試',
        description: '考試科目：數學、社會。'
      },
      {
        id: 'ev-4',
        date: addDays(23),
        title: '全校運動會暨班級大隊接力',
        type: '活動',
        description: '歡迎家長蒞臨操場為五年三班加油打氣！'
      }
    ],
    officers: [
      { id: 'off-1', role: '班長', name: '陳宇軒' },
      { id: 'off-2', role: '副班長', name: '林品妍' },
      { id: 'off-3', role: '風紀股長', name: '張睿恩' },
      { id: 'off-4', role: '學藝股長', name: '黃語彤' },
      { id: 'off-5', role: '衛生股長', name: '吳承翰' },
      { id: 'off-6', role: '體育股長', name: '李宥辰' },
      { id: 'off-7', role: '總務股長', name: '周欣穎' },
      { id: 'off-8', role: '資訊股長', name: '蔡定洋' }
    ],
    honors: [
      {
        id: 'hon-1',
        badge: '🏆',
        category: '整潔標兵',
        student: '五年三班全體同學',
        title: '榮獲本週高年級整潔秩序雙料冠軍！',
        date: addDays(-2)
      },
      {
        id: 'hon-2',
        badge: '📚',
        category: '閱讀小博士',
        student: '黃語彤、林品妍',
        title: '本月課外閱讀達 20 本並完成精采心得分享',
        date: addDays(-5)
      },
      {
        id: 'hon-3',
        badge: '🌟',
        category: '品德之星',
        student: '吳承翰',
        title: '主動協助同學整理座位與發放聯絡簿，熱心助人',
        date: addDays(-8)
      }
    ],
    resources: [
      {
        id: 'res-1',
        category: '考前複習',
        title: '數學第五單元・分數加減重點整理',
        description: '整理常見題型與計算技巧，附練習題與解答。',
        url: 'https://drive.google.com/drive/folders/1lzCXvsf6WniowIKYVoZB7E5g9Lq8wl0q?usp=sharing',
        type: 'PDF / Drive',
        date: addDays(-2)
      },
      {
        id: 'res-2',
        category: '學習單',
        title: '校外教學自然觀察紀錄學習單',
        description: '可提前預覽觀察任務，活動當天老師也會發放紙本。',
        url: 'https://drive.google.com/drive/folders/1lzCXvsf6WniowIKYVoZB7E5g9Lq8wl0q?usp=sharing',
        type: '學習單',
        date: addDays(-4)
      },
      {
        id: 'res-3',
        category: '班級表單',
        title: '115 學年度班級家長聯繫資訊表',
        description: '若聯絡電話或緊急聯絡人有異動，請填寫更新。',
        url: 'https://drive.google.com/drive/folders/1lzCXvsf6WniowIKYVoZB7E5g9Lq8wl0q?usp=sharing',
        type: '線上表單',
        date: addDays(-12)
      },
      {
        id: 'res-4',
        category: '線上資源',
        title: '均一教育平台・五年級數學互動課程',
        description: '搭配學校進度的免費影片與互動習題，適合在家自主複習。',
        url: 'https://www.junyiacademy.org/',
        type: '外部連結',
        date: addDays(-15)
      }
    ],
    // 相簿自訂中繼資料（key 為 Google Drive 資料夾 ID，用來覆寫標題、隱藏相簿、指定封面）
    albumMeta: {},
    // 範例相簿（尚未串接 GAS 雲端相簿時顯示，讓使用者立即體驗相簿與燈箱；後台也可在本機模式直接測試上傳！）
    demoAlbums: [
      {
        id: 'demo-album-1',
        name: '運動會熱血時刻',
        description: '大隊接力、趣味競賽與大家全力衝刺的笑容！',
        date: addDays(-12),
        coverUrl: demo('運動會大隊接力', '五年三班全力衝刺！', '#2D8A6B', '#52B788', '🏃‍♂️'),
        photos: [
          {
            id: 'dp-101',
            name: '開幕進場創意造型合照',
            date: addDays(-12),
            thumbUrl: demo('開幕創意進場', '向日葵班精神抖擻！', '#2D8A6B', '#52B788', '🌻'),
            fullUrl: demo('開幕創意進場', '向日葵班精神抖擻！', '#2D8A6B', '#52B788', '🌻'),
            driveUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
          },
          {
            id: 'dp-102',
            name: '大隊接力最後一棒衝線',
            date: addDays(-12),
            thumbUrl: demo('大隊接力衝線', '全班在跑道旁吶喊加油', '#E96854', '#F4AD3D', '🏅'),
            fullUrl: demo('大隊接力衝線', '全班在跑道旁吶喊加油', '#E96854', '#F4AD3D', '🏅'),
            driveUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
          },
          {
            id: 'dp-103',
            name: '頒獎典禮全班大合照',
            date: addDays(-12),
            thumbUrl: demo('運動會榮譽合影', '團結就是力量！', '#468CD3', '#6AB0F3', '🎉'),
            fullUrl: demo('運動會榮譽合影', '團結就是力量！', '#468CD3', '#6AB0F3', '🎉'),
            driveUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
          }
        ]
      },
      {
        id: 'demo-album-2',
        name: '自然實驗與美勞創作',
        description: '動手做科學實驗與色彩繽紛的教室走廊作品展。',
        date: addDays(-20),
        coverUrl: demo('自然科學小實驗', '動手觀察植物奧秘', '#468CD3', '#38A3A5', '🔬'),
        photos: [
          {
            id: 'dp-201',
            name: '顯微鏡觀察葉片氣孔',
            date: addDays(-20),
            thumbUrl: demo('顯微鏡微觀世界', '分組合作記錄觀察心得', '#468CD3', '#38A3A5', '🔬'),
            fullUrl: demo('顯微鏡微觀世界', '分組合作記錄觀察心得', '#468CD3', '#38A3A5', '🔬'),
            driveUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
          },
          {
            id: 'dp-202',
            name: '水彩校園寫生作品展',
            date: addDays(-18),
            thumbUrl: demo('水彩校園寫生', '每個人眼中獨一無二的校園', '#8465C4', '#E96854', '🎨'),
            fullUrl: demo('水彩校園寫生', '每個人眼中獨一無二的校園', '#8465C4', '#E96854', '🎨'),
            driveUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
          }
        ]
      },
      {
        id: 'demo-album-3',
        name: '班級慶生與閱讀時光',
        description: '溫馨的壽星祝福與午間寧靜閱讀的美好剪影。',
        date: addDays(-28),
        coverUrl: demo('班級溫馨慶生會', '祝本月小壽星生日快樂！', '#F4AD3D', '#E96854', '🎂'),
        photos: [
          {
            id: 'dp-301',
            name: '本月壽星許願合照',
            date: addDays(-28),
            thumbUrl: demo('壽星許願時刻', '滿滿祝福與歡笑', '#F4AD3D', '#E96854', '🎂'),
            fullUrl: demo('壽星許願時刻', '滿滿祝福與歡笑', '#F4AD3D', '#E96854', '🎂'),
            driveUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
          },
          {
            id: 'dp-302',
            name: '晨讀好書分享角',
            date: addDays(-25),
            thumbUrl: demo('晨間閱讀分享', '一起沉浸在故事世界裡', '#2D8A6B', '#468CD3', '📖'),
            fullUrl: demo('晨間閱讀分享', '一起沉浸在故事世界裡', '#2D8A6B', '#468CD3', '📖'),
            driveUrl: window.ClassSite.DEFAULT_CONFIG.driveFolderUrl
          }
        ]
      }
    ]
  };
};
