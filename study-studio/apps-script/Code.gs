/**
 * 공부 스튜디오 — 구글 시트 백엔드 (Google Apps Script) v1.0.0
 * ========================================================
 * 아이패드·폰의 「공부 스튜디오」 앱 기록을 한 시트에 모아 양방향으로 맞춰 줍니다.
 * (학습 세션 · 게임 연구소 보스 · PASS 문제 사진 · 기분 스티커 9칸 · 학습 게임 보관함 · 설정)
 *
 * 준비 (한 번만, 약 3분)
 *  1. 이 시트(`[비공개] 공부 스튜디오`)를 엽니다.
 *  2. 메뉴에서 확장 프로그램 → Apps Script 를 엽니다.
 *  3. 기본 Code.gs 내용을 모두 지우고 이 파일 내용을 그대로 붙여 넣고 저장(Ctrl+S).
 *  4. 배포 → 새 배포 → 유형 선택(⚙) = 웹 앱
 *       · 설명: 공부 스튜디오 동기화
 *       · 다음 사용자로 실행: 나
 *       · 액세스 권한: 모든 사용자   ← 아이패드·폰 앱이 접속하려면 반드시 이 값
 *     → 배포 → 액세스 승인(내 구글 계정) → 웹 앱 URL(.../exec) 복사
 *  5. 앱의 「아빠 공간 → 리포트 & 설정 → ☁️ 아이패드·폰 자동 동기화」에 붙여 넣고
 *     「저장하고 연결」을 누른 뒤, 「🔗 다른 기기 연결 링크 복사」로 만든 링크를
 *     아이패드에서 한 번 열면 그 기기도 자동으로 연결됩니다.
 *
 * 이 스크립트가 하는 일 (API)
 *  · GET  ?action=ping  → 살아 있는지 확인
 *  · GET  ?action=load  → 시트에 있는 모든 기록을 돌려줌 (callback= 이 있으면 JSONP)
 *  · POST (본문 JSON)   → { action: "load" } 또는 { action: "push", data: {...} }
 *      push 는 보낸 기록과 시트 기록을 id + updatedAt 기준으로 합친 뒤, 합친 전체를 돌려줍니다.
 *
 * 병합 규칙 (양방향)
 *  · 같은 id 는 updatedAt 이 더 최신인 쪽을 남깁니다.
 *  · 삭제는 지우지 않고 `deleted = Y` 표시(묘비)로 남겨, 다른 기기에서 다시 살아나지 않게 합니다.
 *  · 시트의 행을 손으로 고쳐도 updatedAt 이 그대로라 앱 기록이 이깁니다. 값은 앱에서 바꾸세요.
 *
 * 자료가 저장되는 탭
 *  sessions : 학습 세션 (id, updatedAt, ...)
 *  bosses   : 게임 연구소 보스 (사진은 photos 탭에 나눠 저장, photoChars = 사진 글자 수)
 *  photos   : PASS 문제 사진 조각 (bossId, chunk, data) — 셀 5만 자 제한을 피하려고 나눕니다
 *  stickers : 아이 기분 스티커 9칸 (index 0~8, dataUrl)
 *  games    : 학습 게임 보관함 (title, url, emoji, order)
 *  settings : 앱 설정 (타이머 등)
 *
 * 코드를 고친 뒤에는 반드시 배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포.
 */

/* ============================ 설정 ============================ */

var SERVICE = 'study-studio';
var VERSION = '1.0.0';
var PHOTO_CHUNK = 45000;   // 사진 한 조각 길이 (셀 5만 자 제한보다 여유)

// 탭별 열 정의. jsonCols 는 배열을 JSON 글자로, boolCols 는 Y/빈칸으로 저장합니다.
var TABS = {
  sessions: {
    name: 'sessions',
    key: 'id',
    cols: ['id', 'updatedAt', 'deleted', 'timestamp', 'endedBy', 'passCount', 'yellowCards',
           'yellowCardTimes', 'childMood', 'moodLabel', 'moodEmoji', 'stickerIndex',
           'dadChecked', 'positives', 'warnings', 'recoveries'],
    numCols: ['updatedAt', 'timestamp', 'passCount', 'yellowCards', 'stickerIndex'],
    jsonCols: ['yellowCardTimes', 'positives', 'warnings', 'recoveries'],
    boolCols: ['deleted', 'dadChecked']
  },
  bosses: {
    name: 'bosses',
    key: 'id',
    cols: ['id', 'updatedAt', 'deleted', 'timestamp', 'trigger', 'tags', 'memo', 'status',
           'gameUrl', 'photoChars'],
    numCols: ['updatedAt', 'timestamp', 'photoChars'],
    jsonCols: ['tags'],
    boolCols: ['deleted'],
    // 사진은 photos 탭에 나눠 저장하고 bosses 탭에는 글자 수만 적습니다.
    heavy: { field: 'photoDataUrl', chars: 'photoChars' }
  },
  stickers: {
    name: 'stickers',
    key: 'id',
    cols: ['id', 'index', 'label', 'updatedAt', 'deleted', 'dataUrl'],
    numCols: ['index', 'updatedAt'],
    boolCols: ['deleted'],
    sortCol: 'index'
  },
  games: {
    name: 'games',
    key: 'id',
    cols: ['id', 'updatedAt', 'deleted', 'title', 'url', 'emoji', 'order'],
    numCols: ['updatedAt', 'order'],
    boolCols: ['deleted'],
    sortCol: 'order'
  },
  settings: {
    name: 'settings',
    key: 'id',
    cols: ['id', 'updatedAt', 'deleted', 'timerEnabled', 'timerMinutes'],
    numCols: ['updatedAt', 'timerMinutes'],
    boolCols: ['deleted', 'timerEnabled'],
    // 설정은 항상 한 줄(id = app_settings)이라 기록이 아니라 객체로 돌려줍니다.
    single: true
  }
};

/* ============================ 진입점 ============================ */

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = p.action || 'load';
  var out = handle(action, null);
  return reply(out, p.callback);
}

function doPost(e) {
  var body = {};
  try {
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, code: 'BAD_JSON', message: '본문을 읽지 못했습니다.' }, null);
  }
  var out = handle(body.action || 'load', body.data || body);
  return reply(out, body.callback);
}

function handle(action, data) {
  try {
    if (action === 'ping') {
      return { ok: true, service: SERVICE, version: VERSION, tabs: Object.keys(TABS), time: new Date().toISOString() };
    }
    if (action === 'load') {
      return { ok: true, service: SERVICE, version: VERSION, data: readAll(), time: new Date().toISOString() };
    }
    if (action === 'push') {
      var merged = mergeAndWrite(data || {});
      return { ok: true, service: SERVICE, version: VERSION, data: merged, time: new Date().toISOString() };
    }
    return { ok: false, code: 'UNKNOWN_ACTION', message: '알 수 없는 요청입니다: ' + action };
  } catch (err) {
    return { ok: false, code: 'SERVER_ERROR', message: String(err && err.message ? err.message : err) };
  }
}

function reply(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    return ContentService
      .createTextOutput(callback + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  // text/plain + CORS 허용 — GitHub Pages(다른 주소)의 앱에서 바로 읽을 수 있게 합니다.
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.TEXT);
}

/* ============================ 읽기 ============================ */

function readAll() {
  var out = {};
  var photoMap = readPhotos();

  Object.keys(TABS).forEach(function (name) {
    var tab = TABS[name];
    var rows = readTab(tab);
    if (tab.single) {
      out[name] = rows.length ? stripHeavy(tab, rows[0]) : null;
    } else {
      out[name] = rows.map(function (r) { return stripHeavy(tab, r); });
    }
  });

  // 보스 사진 조립
  (out.bosses || []).forEach(function (b) {
    var chunks = photoMap[b.id];
    if (chunks && chunks.length) b.photoDataUrl = chunks.join('');
    delete b.photoChars;
  });
  return out;
}

function readTab(tab) {
  var sheet = getSheet(tab.name);
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var values = sheet.getRange(2, 1, last - 1, tab.cols.length).getValues();
  var header = sheet.getRange(1, 1, 1, tab.cols.length).getValues()[0];
  // 헤더 순서가 바뀌어도 열 이름으로 찾습니다.
  var pos = {};
  tab.cols.forEach(function (c) {
    var at = header.indexOf(c);
    pos[c] = at >= 0 ? at : -1;
  });
  var rows = [];
  values.forEach(function (row) {
    var o = {};
    var empty = true;
    tab.cols.forEach(function (c) {
      var v = pos[c] >= 0 ? row[pos[c]] : '';
      o[c] = fromCell(tab, c, v);
      if (o[c] !== '' && o[c] !== null && o[c] !== 0 && o[c] !== false) empty = false;
    });
    if (!o.id || empty === true) return;
    rows.push(o);
  });
  return rows;
}

function readPhotos() {
  var map = {};
  var sheet = getSheet('photos');
  var last = sheet.getLastRow();
  if (last < 2) return map;
  var values = sheet.getRange(2, 1, last - 1, 3).getValues();
  values.forEach(function (r) {
    var id = String(r[0] || '');
    if (!id) return;
    var chunk = Number(r[1]) || 0;
    if (!map[id]) map[id] = [];
    map[id][chunk] = String(r[2] || '');
  });
  Object.keys(map).forEach(function (id) {
    map[id] = map[id].filter(function (x) { return typeof x === 'string'; });
  });
  return map;
}

/* ============================ 병합·쓰기 ============================ */

function mergeAndWrite(payload) {
  var incoming = {
    sessions: payload.sessions || [],
    bosses: payload.bosses || [],
    stickers: payload.stickers || [],
    games: payload.games || [],
    settings: payload.settings || null
  };
  var storedPhotos = readPhotos();
  var mergedAll = {};

  ['sessions', 'stickers', 'games'].forEach(function (name) {
    var tab = TABS[name];
    var stored = {};
    readTab(tab).forEach(function (r) { stored[r.id] = r; });
    (incoming[name] || []).forEach(function (rec) {
      if (!rec || !rec.id) return;
      stored[rec.id] = pickNewer(stored[rec.id], rec);
    });
    var list = Object.keys(stored).map(function (k) { return stored[k]; });
    writeTab(tab, list);
    mergedAll[name] = list;
  });

  // 보스 — 시트에 있던 사진을 붙여 두고 최신 기록끼리 합칩니다.
  var bossTab = TABS.bosses;
  var storedBosses = {};
  readTab(bossTab).forEach(function (r) {
    var chunks = storedPhotos[r.id];
    if (chunks && chunks.length) r.photoDataUrl = chunks.join('');
    storedBosses[r.id] = r;
  });
  (incoming.bosses || []).forEach(function (rec) {
    if (!rec || !rec.id) return;
    var prev = storedBosses[rec.id];
    var winner = pickNewer(prev, rec);
    // 사진은 photos 탭에만 있습니다. 이번에 사진을 보내지 않았으면 시트에 있던 사진을 그대로 달고 갑니다.
    if (winner === rec && prev && !prev.deleted && !rec.photoDataUrl) {
      rec.photoDataUrl = prev.photoDataUrl || '';
    }
    storedBosses[rec.id] = winner;
  });
  var bossList = Object.keys(storedBosses).map(function (k) { return storedBosses[k]; });

  // 사진 탭은 합친 보스 목록에서 통째로 다시 씁니다 (사진이 사라진 보스는 빠짐).
  var newPhotos = {};
  bossList.forEach(function (b) {
    b.photoDataUrl = b.photoDataUrl ? String(b.photoDataUrl) : '';
    if (!b.deleted && b.photoDataUrl) newPhotos[b.id] = splitChunks(b.photoDataUrl);
    b.photoChars = b.photoDataUrl ? b.photoDataUrl.length : 0;
  });
  writePhotos(newPhotos);
  writeTab(bossTab, bossList);
  mergedAll.bosses = bossList;

  // 설정 (한 줄)
  var settingsTab = TABS.settings;
  var storedSettings = readTab(settingsTab)[0] || null;
  var mergedSettings = incoming.settings ? pickNewer(storedSettings, incoming.settings) : storedSettings;
  if (mergedSettings && mergedSettings.id) writeTab(settingsTab, [mergedSettings]);
  mergedAll.settings = mergedSettings;

  // 돌려줄 때는 앱이 쓰는 필드만 남깁니다 (사진은 그대로 붙여서).
  Object.keys(mergedAll).forEach(function (name) {
    if (name === 'settings') return;
    mergedAll[name] = mergedAll[name].map(function (r) {
      var o = pickFields(TABS[name], r);
      if (name === 'bosses') {
        o.photoDataUrl = r.photoDataUrl || '';
        delete o.photoChars;
      }
      return o;
    });
  });
  return mergedAll;
}

function pickNewer(a, b) {
  if (!a) return b;
  var ua = Number(a.updatedAt) || 0;
  var ub = Number(b.updatedAt) || 0;
  if (ub > ua) return b;
  if (ub < ua) return a;
  // 같은 시각이면 살아 있는 쪽(삭제 아님)을 남깁니다.
  if (a.deleted && !b.deleted) return b;
  return a;
}

function pickFields(tab, rec) {
  var o = {};
  tab.cols.forEach(function (c) { if (rec[c] !== undefined) o[c] = rec[c]; });
  return o;
}

function stripHeavy(tab, rec) {
  var o = {};
  tab.cols.forEach(function (c) { o[c] = rec[c]; });
  if (tab.heavy) o[tab.heavy.field] = '';
  return o;
}

function writeTab(tab, rows) {
  var sheet = getSheet(tab.name);
  ensureHeader(sheet, tab);

  var last = sheet.getLastRow();
  var index = {};
  if (last >= 2) {
    var ids = sheet.getRange(2, 1, last - 1, 1).getValues();
    ids.forEach(function (r, i) {
      var id = String(r[0] || '');
      if (id) index[id] = i + 2;
    });
  }

  var toAppend = [];
  rows.forEach(function (rec) {
    var values = tab.cols.map(function (c) { return toCell(tab, c, rec[c]); });
    var at = index[rec.id];
    if (at) {
      sheet.getRange(at, 1, 1, values.length).setValues([values]);
    } else {
      toAppend.push(values);
    }
  });
  if (toAppend.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, tab.cols.length).setValues(toAppend);
  }
}

function writePhotos(photos) {
  var sheet = getSheet('photos');
  ensureHeader(sheet, { cols: ['bossId', 'chunk', 'data'] });
  var rows = [['bossId', 'chunk', 'data']];
  Object.keys(photos).forEach(function (id) {
    var list = photos[id];
    list.forEach(function (chunk, i) {
      rows.push([id, i + 1, chunk]);
    });
  });
  var need = rows.length;
  if (sheet.getMaxRows() < need) sheet.insertRowsAfter(sheet.getMaxRows(), need - sheet.getMaxRows());
  var existing = Math.max(sheet.getLastRow(), need);
  sheet.getRange(1, 1, existing, 3).clearContent();
  sheet.getRange(1, 1, need, 3).setValues(rows);
}

function ensureHeader(sheet, tab) {
  var want = sheet.getRange(1, 1, 1, tab.cols.length).getValues()[0];
  var ok = true;
  tab.cols.forEach(function (c, i) { if (String(want[i] || '') !== c) ok = false; });
  if (!ok) sheet.getRange(1, 1, 1, tab.cols.length).setValues([tab.cols]);
}

function getSheet(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  return sheet;
}

function splitChunks(s) {
  var out = [];
  for (var i = 0; i < s.length; i += PHOTO_CHUNK) out.push(s.substring(i, i + PHOTO_CHUNK));
  return out.length ? out : [''];
}

function joinedLength(list) {
  return list.join('').length;
}

/* ============================ 셀 변환 ============================ */

function toCell(tab, col, v) {
  if (tab.boolCols && tab.boolCols.indexOf(col) >= 0) return v ? 'Y' : '';
  if (tab.jsonCols && tab.jsonCols.indexOf(col) >= 0) {
    if (v === undefined || v === null || v === '') return '[]';
    try { return JSON.stringify(v); } catch (e) { return '[]'; }
  }
  if (v === undefined || v === null) return '';
  if (tab.numCols && tab.numCols.indexOf(col) >= 0) {
    var n = Number(v);
    return isNaN(n) ? '' : n;
  }
  return String(v);
}

function fromCell(tab, col, v) {
  if (tab.boolCols && tab.boolCols.indexOf(col) >= 0) {
    return v === true || v === 'Y' || v === 'y' || v === 'TRUE' || v === 'true' || v === 1;
  }
  if (tab.jsonCols && tab.jsonCols.indexOf(col) >= 0) {
    if (v === '' || v === null || v === undefined) return [];
    if (typeof v !== 'string') return v;
    try {
      var parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  if (v === '' || v === null || v === undefined) return '';
  if (tab.numCols && tab.numCols.indexOf(col) >= 0) {
    var n = Number(v);
    return isNaN(n) ? '' : n;
  }
  return String(v);
}

/* ============================ 점검용 ============================ */

/** 편집기에서 한 번 실행하면 시트 구조를 맞추고 결과를 로그로 보여줍니다. */
function setup() {
  Object.keys(TABS).forEach(function (name) {
    var tab = TABS[name];
    ensureHeader(getSheet(tab.name), tab);
  });
  ensureHeader(getSheet('photos'), { cols: ['bossId', 'chunk', 'data'] });
  var all = readAll();
  Logger.log('sessions %s · bosses %s · stickers %s · games %s · settings %s',
    all.sessions.length, all.bosses.length, all.stickers.length, all.games.length, all.settings ? '있음' : '없음');
  return all;
}
