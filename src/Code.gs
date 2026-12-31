// 旅行規劃 App 的後端（Google Apps Script）
// 資料都存在這個 Google Sheets 的四個分頁裡。
// 每個分頁的欄位順序要跟下面 fields 的順序一樣。
// 分頁不存在的話（例如全新的空白試算表），程式會自動建立，標題用 headers，每一欄的格式用 formats。
// formats：'@' 純文字、'yyyy-mm-dd' 日期、'hh:mm' 時間、'' 不設定

// 下面這行讓程式只能存取「這一個」表格，不能存取你 Google Drive 裡的其他表格
/** @OnlyCurrentDoc */

var TABLES = {
  trips: {
    sheet: '旅行',
    fields: ['id', 'name', 'start', 'end', 'members', 'currency', 'timeZone'],
    headers: ['ID', '名稱', '開始日期', '結束日期', '成員', '貨幣', '時區'],
    formats: ['@', '@', 'yyyy-mm-dd', 'yyyy-mm-dd', '@', '@', '@']
  },
  places: {
    sheet: '地點',
    fields: ['id', 'tripId', 'name', 'address', 'lat', 'lng', 'category', 'date', 'order', 'time', 'note', 'linkId', 'endTime', 'howTo'],
    headers: ['ID', '旅行ID', '名稱', '地址', '緯度', '經度', '分類', '日期', '順序', '時間', '備註', '交通連結', '結束時間', '怎麼去'],
    formats: ['@', '@', '@', '@', '0.000000', '0.000000', '@', 'yyyy-mm-dd', '0', 'hh:mm', '@', '@', 'hh:mm', '@']
  },
  expenses: {
    sheet: '費用',
    fields: ['id', 'tripId', 'date', 'title', 'category', 'amount', 'payer', 'sharedBy', 'received', 'placeLink'],
    headers: ['ID', '旅行ID', '日期', '項目', '分類', '金額', '付款人', '分攤人', '已收金額', '地點連結'],
    formats: ['@', '@', 'yyyy-mm-dd', '@', '@', '#,##0.00', '@', '@', '#,##0.00', '@']
  },
  packing: {
    sheet: '行李',
    fields: ['id', 'tripId', 'category', 'item', 'owner', 'done'],
    headers: ['ID', '旅行ID', '分類', '物品', '負責人', '已準備'],
    formats: ['@', '@', '@', '@', '@', '']
  }
};

// 常用行李清單（按「載入常用清單」時加入）
var PACKING_TEMPLATE = [
  ['證件', '護照'],
  ['證件', '機票 / 登機證'],
  ['證件', '酒店訂房確認'],
  ['證件', '信用卡'],
  ['證件', '當地貨幣現金'],
  ['電子產品', '手機充電器'],
  ['電子產品', '行動電源'],
  ['電子產品', '轉換插頭'],
  ['電子產品', '耳機'],
  ['衣物', '換洗衣服'],
  ['衣物', '內衣褲'],
  ['衣物', '睡衣'],
  ['衣物', '外套'],
  ['盥洗用品', '牙刷牙膏'],
  ['盥洗用品', '洗面乳'],
  ['盥洗用品', '保養品'],
  ['藥品', '常備藥'],
  ['藥品', '口罩'],
  ['其他', '雨傘'],
  ['其他', '水壺']
];

// 打開網頁 app 時會執行這個函式
function doGet(e) {
  // 打開網頁時就把資料放進網頁裡，不用等網頁打開後再跟伺服器要一次資料（快 1～2 秒）
  var template = HtmlService.createTemplateFromFile('Index');
  // 網址加 ?lang=en 就打開英文版（分享給看不懂中文的朋友）；網頁標題在這裡換，其他的在網頁裡換
  var lang = (e && e.parameter && e.parameter.lang) || '';
  var json = '';
  try {
    json = JSON.stringify(getStartData());
  } catch (e) {
    json = ''; // 讀不到的話，網頁會自己再要一次資料
  }
  // 把資料裡的小於符號換掉，避免資料裡的 HTML 標籤把網頁弄壞
  template.startData = json.replace(/</g, '\\u003c');
  return template.evaluate()
    .setTitle(lang === 'en' ? 'Trip Planner' : '旅行規劃')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------- 英文版：翻譯行程內容 ----------

// 用 Google 翻譯把行程內容（地點名稱、備註…）翻成英文
// target 可以是 'en'（英文，預設）或 'es'（西班牙文，問路卡用）
// 回傳 { 原本的文字: 翻好的文字 }。翻過的放在快取 6 小時，不用每次重翻
// 沒翻成功的不會放進去，網頁先顯示原文，下次打開再試
function translateTexts(texts, target) {
  if (target !== 'es') target = 'en';
  var cache = CacheService.getScriptCache();
  var result = {};
  var keys = [];
  for (var i = 0; i < texts.length; i++) {
    keys.push(translationKey(texts[i], target));
  }
  var saved = cache.getAll(keys);
  var todo = [];
  for (var j = 0; j < texts.length; j++) {
    if (isTranslated(texts[j], saved[keys[j]])) {
      result[texts[j]] = saved[keys[j]];
    } else {
      todo.push(texts[j]);
    }
  }

  // 分成幾批，每批最多約 4000 個字，一批只要叫一次 Google 翻譯
  var chunks = [];
  var chunk = [];
  var size = 0;
  for (var k = 0; k < todo.length; k++) {
    var length = String(todo[k]).length;
    if (chunk.length > 0 && size + length > 4000) {
      chunks.push(chunk);
      chunk = [];
      size = 0;
    }
    chunk.push(todo[k]);
    size = size + length + 1;
  }
  if (chunk.length > 0) chunks.push(chunk);

  var toSave = {};
  for (var c = 0; c < chunks.length; c++) {
    var english = translateBatch(chunks[c], target);
    for (var m = 0; m < chunks[c].length; m++) {
      if (!isTranslated(chunks[c][m], english[m])) continue;
      result[chunks[c][m]] = english[m];
      toSave[translationKey(chunks[c][m], target)] = english[m];
    }
  }
  if (todo.length > 0) {
    cache.putAll(toSave, 21600);
  }
  return result;
}

// 一批文字一行一個，一起翻；沒翻好的（或行數對不上時）再一個一個翻
// 直接告訴 Google 原文是中文。讓它自己猜的話，夾很多西文的句子會被當成西文，中文就沒翻
function translateBatch(texts, target) {
  var lines = [];
  for (var i = 0; i < texts.length; i++) {
    lines.push(String(texts[i]).replace(/\s*\n\s*/g, ' '));
  }
  var list = [];
  try {
    list = LanguageApp.translate(lines.join('\n'), 'zh-TW', target).split('\n');
  } catch (e) {
    console.error('整批翻譯失敗：' + e);
  }
  if (list.length !== lines.length) list = [];

  for (var k = 0; k < lines.length; k++) {
    if (isTranslated(lines[k], list[k])) {
      list[k] = list[k].trim();
      continue;
    }
    try {
      Utilities.sleep(200); // 太快的話 Google 會拒絕
      list[k] = LanguageApp.translate(lines[k], 'zh-TW', target);
    } catch (e) {
      console.error('單句翻譯失敗：' + e);
      list[k] = '';
    }
  }
  return list;
}

function countChinese(text) {
  var found = String(text || '').match(/[\u3400-\u9fff]/g);
  return found ? found.length : 0;
}

// 中文字少了一半以上才算翻好（有些店名可能還會留一兩個中文字）
function isTranslated(from, to) {
  if (!to) return false;
  return countChinese(to) * 2 < countChinese(from);
}

// 快取的 key 不能太長，所以用文字算出一個短的代號
function translationKey(text, target) {
  text = String(text);
  var hash = 0;
  for (var i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return target + '_' + text.length + '_' + (hash >>> 0).toString(16);
}

// ---------- 讀取資料 ----------

function getSheet(tableName) {
  var sheetName = TABLES[tableName].sheet;
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    sheet = createTableSheet(tableName);
  }
  return sheet;
}

// 建立一個新分頁：第一列是標題，下面每一欄先設好格式
// （不設的話，Google 會把 2027-01-05 或 09:00 照你的地區設定改成別的樣子）
function createTableSheet(tableName) {
  var table = TABLES[tableName];
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheet;
  try {
    sheet = spreadsheet.insertSheet(table.sheet);
  } catch (e) {
    // 同時有兩個人打開網頁，另一個人剛好先建好了
    sheet = spreadsheet.getSheetByName(table.sheet);
    if (sheet) return sheet;
    throw e;
  }
  sheet.getRange(1, 1, 1, table.headers.length).setValues([table.headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  var rowCount = sheet.getMaxRows() - 1;
  for (var i = 0; i < table.formats.length; i++) {
    if (table.formats[i] !== '') {
      sheet.getRange(2, i + 1, rowCount, 1).setNumberFormat(table.formats[i]);
    }
  }
  return sheet;
}

// 把整個分頁讀成物件的列表
// 用 getDisplayValues 讀「畫面上看到的文字」，這樣日期就是 2027-01-05 這種格式
function readTable(tableName) {
  var fields = TABLES[tableName].fields;
  var sheet = getSheet(tableName);
  var lastRow = sheet.getLastRow();
  var rows = [];
  if (lastRow < 2) {
    return rows;
  }
  var values = sheet.getRange(2, 1, lastRow - 1, fields.length).getDisplayValues();
  for (var i = 0; i < values.length; i++) {
    if (values[i][0] === '') {
      continue;
    }
    var item = {};
    for (var j = 0; j < fields.length; j++) {
      item[fields[j]] = values[i][j];
    }
    rows.push(item);
  }
  return rows;
}

function filterByTrip(rows, tripId) {
  var result = [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].tripId === tripId) {
      result.push(rows[i]);
    }
  }
  return result;
}

// 網頁一次拿到所有需要的資料：全部旅行 + 目前這個旅行的地點、費用、行李
// 讀某個旅行的資料。平常從快取拿（快很多）；fresh = true 時直接讀試算表
function getData(tripId, fresh) {
  var all = (fresh || writing) ? readAllData() : getStartData();
  if (all.byTrip[tripId]) return all.byTrip[tripId];
  if (all.trips.length > 0) return all.byTrip[all.trips[0].id];
  return { trips: [], tripId: '', places: [], expenses: [], packing: [] };
}

// ---------- 快取 ----------
// 打開試算表讀資料要 1.5～3 秒，所以把讀到的資料放在快取裡（最多 6 小時）
// 每次存檔都會清掉快取；網頁打開後和每 60 秒也會直接讀一次試算表，順便更新快取
var CACHE_KEY = 'allData';
var writing = false; // 正在存檔時，一律直接讀試算表

function getStartData() {
  var cached = null;
  try {
    cached = CacheService.getScriptCache().get(CACHE_KEY);
  } catch (e) {}
  if (cached) return JSON.parse(cached);
  return readAllData();
}

function clearDataCache() {
  try {
    CacheService.getScriptCache().remove(CACHE_KEY);
  } catch (e) {}
}

// 直接讀試算表：每個旅行的資料都準備好，然後放進快取
function readAllData() {
  var trips = readTable('trips');
  var places = readTable('places');
  var expenses = readTable('expenses');
  var packing = readTable('packing');
  var props = PropertiesService.getScriptProperties().getProperties();
  var byTrip = {};
  for (var i = 0; i < trips.length; i++) {
    var id = trips[i].id;
    var tripPlaces = filterByTrip(places, id);
    var hasCalendar = !!props['calendar_' + id];
    byTrip[id] = {
      trips: trips,
      tripId: id,
      places: tripPlaces,
      expenses: filterByTrip(expenses, id),
      packing: filterByTrip(packing, id),
      hasCalendar: hasCalendar,
      // 行程跟上次同步時不一樣（例如直接改了試算表），網頁看到就會自動同步日曆
      calendarOld: hasCalendar && props['synced_' + id] !== planCode(trips[i], tripPlaces)
    };
  }
  var all = { trips: trips, byTrip: byTrip };
  try {
    // 快取每筆最多 100KB，太大就不放
    CacheService.getScriptCache().put(CACHE_KEY, JSON.stringify(all), 21600);
  } catch (e) {}
  return all;
}

// ---------- 寫入資料 ----------

// 同一時間只讓一個人寫入，避免兩個人同時改時資料錯亂
function withLock(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  writing = true;
  clearDataCache(); // 存檔中途出錯的話，也不會留下舊的快取
  try {
    return work();
  } finally {
    writing = false;
    lock.releaseLock();
  }
}

// 找出某個 ID 在第幾列，找不到就回傳 -1
function findRow(tableName, id) {
  var sheet = getSheet(tableName);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return -1;
  }
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) {
      return i + 2;
    }
  }
  return -1;
}

// 把物件轉成一列，順序跟 fields 一樣
function toRow(tableName, item) {
  var fields = TABLES[tableName].fields;
  var row = [];
  for (var i = 0; i < fields.length; i++) {
    var key = fields[i];
    var value = item[key];
    if (value === undefined || value === null) {
      value = '';
    }
    if (key === 'done') {
      value = (value === true || value === 'TRUE');
    }
    row.push(value);
  }
  return row;
}

// 新增或修改一筆資料：有 id 就修改，沒有 id 就新增
// cost：地點的費用（可以不給），會跟這個地點連在一起
function saveItem(tableName, item, cost) {
  if (tableName === 'places') fillCoords(item);
  return withLock(function () {
    var sheet = getSheet(tableName);
    var fields = TABLES[tableName].fields;
    if (!item.id) {
      item.id = Utilities.getUuid();
      sheet.appendRow(toRow(tableName, item));
    } else {
      var row = findRow(tableName, item.id);
      if (row === -1) {
        throw new Error('找不到這筆資料，可能已經被別人刪除了。');
      }
      sheet.getRange(row, 1, 1, fields.length).setValues([toRow(tableName, item)]);
    }
    if (tableName === 'places') saveCost(cost, item.linkId || item.id);

    var tripId = item.tripId;
    if (tableName === 'trips') {
      tripId = item.id;
    }
    return getData(tripId);
  });
}

// 一次新增好幾筆資料（例如交通的起點和終點），全部寫完才回傳
// linkTogether 是 true 的話，這幾筆會共用一個 linkId，刪除其中一筆時會一起刪除
function saveItems(tableName, items, linkTogether, cost) {
  return withLock(function () {
    var sheet = getSheet(tableName);
    var tripId = '';
    var linkId = linkTogether ? Utilities.getUuid() : '';
    for (var i = 0; i < items.length; i++) {
      items[i].id = Utilities.getUuid();
      if (linkId) items[i].linkId = linkId;
      sheet.appendRow(toRow(tableName, items[i]));
      tripId = items[i].tripId;
    }
    if (tableName === 'places' && items.length > 0) saveCost(cost, linkId || items[0].id);
    return getData(tripId);
  });
}

// 刪除一筆資料。刪除旅行時，也會刪掉它的地點、費用和行李
function deleteItem(tableName, id, tripId) {
  return withLock(function () {
    var row = findRow(tableName, id);
    if (row !== -1) {
      if (tableName === 'places') {
        var linkColumn = TABLES.places.fields.indexOf('linkId') + 1;
        var placeLink = getSheet('places').getRange(row, linkColumn).getDisplayValue() || id;
        deleteLinkedPlaces(row);
        deleteCostsOf(placeLink);
      } else {
        getSheet(tableName).deleteRow(row);
      }
    }
    if (tableName === 'trips') {
      deleteRowsOfTrip('places', id);
      deleteRowsOfTrip('expenses', id);
      deleteRowsOfTrip('packing', id);
      tripId = '';
    }
    return getData(tripId);
  });
}

// 整組重建（編輯交通或住宿時用）：刪掉同一個 linkId 的所有地點，再用新的資料建立，linkId 不變
function replaceGroup(tripId, linkId, items, cost) {
  return withLock(function () {
    if (!linkId) throw new Error('缺少 linkId');
    var sheet = getSheet('places');
    var linkColumn = TABLES.places.fields.indexOf('linkId') + 1;
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var links = sheet.getRange(2, linkColumn, lastRow - 1, 1).getDisplayValues();
      for (var i = links.length - 1; i >= 0; i--) {
        if (links[i][0] === linkId) sheet.deleteRow(i + 2);
      }
    }
    for (var j = 0; j < items.length; j++) {
      items[j].id = Utilities.getUuid();
      items[j].linkId = linkId;
      sheet.appendRow(toRow('places', items[j]));
    }
    saveCost(cost, linkId);
    return getData(tripId);
  });
}

// 刪除一個地點；如果它是交通或住宿那一組的其中一站，整組一起刪除
function deleteLinkedPlaces(row) {
  var sheet = getSheet('places');
  var linkColumn = TABLES.places.fields.indexOf('linkId') + 1;
  var linkId = sheet.getRange(row, linkColumn).getDisplayValue();
  if (!linkId) {
    sheet.deleteRow(row);
    return;
  }
  var lastRow = sheet.getLastRow();
  var links = sheet.getRange(2, linkColumn, lastRow - 1, 1).getDisplayValues();
  // 從最下面往上刪，這樣列號不會亂掉
  for (var i = links.length - 1; i >= 0; i--) {
    if (links[i][0] === linkId) {
      sheet.deleteRow(i + 2);
    }
  }
}

// 一次修改很多筆已經存在的資料（例如全部已結清）
function updateItems(tableName, items, tripId) {
  return withLock(function () {
    var sheet = getSheet(tableName);
    var fields = TABLES[tableName].fields;
    for (var i = 0; i < items.length; i++) {
      var row = findRow(tableName, items[i].id);
      if (row !== -1) {
        sheet.getRange(row, 1, 1, fields.length).setValues([toRow(tableName, items[i])]);
      }
    }
    return getData(tripId);
  });
}

// 行程的費用：有金額就新增或更新，金額清空就刪掉。cost 沒給就不動
// placeLink 是地點的 ID，或一整組（住宿／交通）的連結 ID
function saveCost(cost, placeLink) {
  if (!cost) return;
  var sheet = getSheet('expenses');
  var row = -1;
  if (cost.id) row = findRow('expenses', cost.id);
  if (cost.amount === '' || cost.amount === null || cost.amount === undefined) {
    if (row !== -1) sheet.deleteRow(row);
    return;
  }
  cost.placeLink = placeLink;
  if (row === -1) {
    cost.id = Utilities.getUuid();
    sheet.appendRow(toRow('expenses', cost));
  } else {
    sheet.getRange(row, 1, 1, TABLES.expenses.fields.length).setValues([toRow('expenses', cost)]);
  }
}

// 刪除行程時，連在一起的費用也一起刪
function deleteCostsOf(placeLink) {
  var sheet = getSheet('expenses');
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  var column = TABLES.expenses.fields.indexOf('placeLink') + 1;
  var links = sheet.getRange(2, column, lastRow - 1, 1).getDisplayValues();
  for (var i = links.length - 1; i >= 0; i--) {
    if (links[i][0] === placeLink) sheet.deleteRow(i + 2);
  }
}

function deleteRowsOfTrip(tableName, tripId) {
  var sheet = getSheet(tableName);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return;
  }
  var tripIds = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
  // 從最下面往上刪，這樣列號不會亂掉
  for (var i = tripIds.length - 1; i >= 0; i--) {
    if (tripIds[i][0] === tripId) {
      sheet.deleteRow(i + 2);
    }
  }
}

// 拖放地點之後，更新地點的「日期」和「順序」
// changes 的格式：[{id: '...', date: '2027-01-05', order: 1}, ...]
function savePlaceOrder(tripId, changes) {
  return withLock(function () {
    var sheet = getSheet('places');
    var fields = TABLES.places.fields;
    var dateColumn = fields.indexOf('date') + 1;
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
      for (var i = 0; i < changes.length; i++) {
        for (var j = 0; j < ids.length; j++) {
          if (ids[j][0] === changes[i].id) {
            // 日期和順序是相鄰的兩欄，一次寫入
            sheet.getRange(j + 2, dateColumn, 1, 2).setValues([[changes[i].date, changes[i].order]]);
          }
        }
      }
    }
    return getData(tripId);
  });
}

// 一次加入常用行李清單
function addPackingTemplate(tripId) {
  return withLock(function () {
    var sheet = getSheet('packing');

    // 這個旅行已經有的物品，就不要再加一次
    var existing = [];
    var current = filterByTrip(readTable('packing'), tripId);
    for (var j = 0; j < current.length; j++) {
      existing.push(current[j].item);
    }

    var rows = [];
    for (var i = 0; i < PACKING_TEMPLATE.length; i++) {
      var item = PACKING_TEMPLATE[i][1];
      if (existing.indexOf(item) === -1) {
        rows.push([Utilities.getUuid(), tripId, PACKING_TEMPLATE[i][0], item, '', false]);
      }
    }
    if (rows.length === 0) {
      return getData(tripId);
    }
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
    return getData(tripId);
  });
}

// ---------- 搜尋地點 ----------

// 用 Google 內建的地理編碼服務找地點，不需要 API key
function searchPlaces(query, lang) {
  var response = Maps.newGeocoder().setLanguage(lang === 'en' ? 'en' : 'zh-TW').geocode(query);
  var list = [];
  if (response.status !== 'OK') {
    return list;
  }
  for (var i = 0; i < response.results.length && i < 5; i++) {
    var result = response.results[i];
    var name = findPlaceName(result, query);
    list.push({
      name: name,
      address: result.formatted_address,
      lat: result.geometry.location.lat,
      lng: result.geometry.location.lng
    });
  }
  return list;
}

// 只填了地址、沒有座標的地點：用地址查座標，地圖上才看得到。查不到就照樣存檔
function fillCoords(place) {
  if (!place.address || place.lat || place.lng) return;
  try {
    var results = searchPlaces(place.address);
    if (results.length === 0) return;
    place.lat = results[0].lat;
    place.lng = results[0].lng;
  } catch (error) {
    console.log('查座標失敗：' + error.message);
  }
}

// 地點的名稱：結果裡有景點、建築物或公園的名字就用它，
// 沒有的話就用使用者輸入的文字（不要用門牌號碼或路名當名稱）
function findPlaceName(result, query) {
  var nameTypes = ['point_of_interest', 'establishment', 'premise', 'park', 'airport', 'natural_feature', 'train_station', 'transit_station'];
  var components = result.address_components || [];
  for (var i = 0; i < components.length; i++) {
    var types = components[i].types || [];
    for (var j = 0; j < types.length; j++) {
      if (nameTypes.indexOf(types[j]) !== -1) {
        return components[i].long_name;
      }
    }
  }
  return query;
}

// ---------- 怎麼去下一站 ----------

// 用 Google 內建的路線服務，算走路、開車、大眾運輸和混合（叫車＋大眾運輸）各要多久，不需要 API key
// from、to 例如 { lat: '20.66', lng: '-105.24' }
// date、time 是排定到達的當地時間：大眾運輸照這個時間查班次；沒填或已經過了，就查現在的班次
function getRoutes(from, to, date, time, lang) {
  var cache = CacheService.getScriptCache();
  var key = 'route4_' + [from.lat, from.lng, to.lat, to.lng, date, time, lang].join('_');
  var saved = cache.get(key);
  if (saved) return JSON.parse(saved);

  var arrival = null;
  if (date && time) {
    var zone = timeZoneOf(to, '', {});
    if (zone) arrival = Utilities.parseDate(date + ' ' + time, zone, 'yyyy-MM-dd HH:mm');
    if (arrival && arrival < new Date()) arrival = null;
  }

  var routes = {
    walking: findRoute(from, to, 'walking', null, lang),
    driving: findRoute(from, to, 'driving', null, lang),
    transit: findRoute(from, to, 'transit', arrival, lang),
    mixed: null
  };
  // 開車超過 30 分鐘的才算混合，近的直接叫車就好
  if (routes.transit && routes.driving && routes.driving.minutes > 30) {
    routes.mixed = findMixedRoute(from, to, routes.transit.ride, lang);
  }
  cache.put(key, JSON.stringify(routes), 21600);
  return routes;
}

// 查一種交通方式，找不到路線就回傳 null
function findRoute(from, to, mode, arrival, lang) {
  var finder = Maps.newDirectionFinder()
    .setLanguage(lang === 'en' ? 'en' : 'zh-TW')
    .setOrigin(Number(from.lat), Number(from.lng))
    .setDestination(Number(to.lat), Number(to.lng))
    .setMode(mode);
  if (arrival) finder.setArrive(arrival);
  var response = finder.getDirections();
  if (response.status !== 'OK' || response.routes.length === 0) return null;

  var leg = response.routes[0].legs[0];
  var lines = [];
  var ferry = false;
  var walkSeconds = 0;
  var busOnly = true;
  var ride = null; // 搭最久的那一段
  for (var i = 0; i < leg.steps.length; i++) {
    var step = leg.steps[i];
    if (step.maneuver === 'ferry') ferry = true;
    if (step.travel_mode === 'WALKING') walkSeconds += step.duration.value;
    if (step.transit_details) {
      var transit = step.transit_details;
      var isBus = transit.line.vehicle.type === 'BUS';
      var line = transit.line.vehicle.name + ' ';
      // 公車加上公司名稱（例如 Metrobus 7），不然只有號碼，容易跟地鐵 7 號線搞混
      if (isBus && transit.line.agencies && transit.line.agencies.length > 0) line += transit.line.agencies[0].name + ' ';
      line += (transit.line.short_name || transit.line.name || '') +
        '（' + transit.departure_stop.name + ' → ' + transit.arrival_stop.name + '）';
      var minutes = Math.round(step.duration.value / 60);
      lines.push(line);
      if (!isBus) busOnly = false;
      if (!ride || minutes > ride.minutes) {
        ride = {
          line: line,
          minutes: minutes,
          from: transit.departure_stop.location,
          to: transit.arrival_stop.location
        };
      }
    }
  }
  // 附近沒有公車或地鐵時，Google 會叫你全部用走的，這種不算大眾運輸
  if (mode === 'transit' && lines.length === 0) return null;
  return {
    minutes: Math.round(leg.duration.value / 60),
    duration: leg.duration.text,
    distance: leg.distance.text,
    ferry: ferry,
    lines: lines,
    walkMinutes: Math.round(walkSeconds / 60),
    busOnly: busOnly,
    ride: ride
  };
}

// 混合：叫車（或走路）到車站 → 搭最久的那一段 → 叫車（或走路）到目的地
function findMixedRoute(from, to, ride, lang) {
  var before = findShortRoute(from, ride.from, lang);
  var after = findShortRoute(ride.to, to, lang);
  if (!before || !after) return null;
  // 兩頭都走路就是一般的大眾運輸；兩頭都要叫車太麻煩，不如直接叫車
  if (before.mode === after.mode) return null;
  return {
    minutes: before.minutes + ride.minutes + after.minutes + 10, // 多算 10 分鐘等車和換車
    before: before,
    ride: ride,
    after: after
  };
}

// 車站前後的短程：走路 15 分鐘以內就走路，不然叫車
function findShortRoute(from, to, lang) {
  var walking = findRoute(from, to, 'walking', null, lang);
  if (walking && walking.minutes <= 15) return { mode: 'walking', minutes: walking.minutes };
  var driving = findRoute(from, to, 'driving', null, lang);
  if (driving) return { mode: 'driving', minutes: driving.minutes };
  return null;
}

// ---------- 同步到 Google 日曆 ----------
// 第一次用日曆功能前，在 Apps Script 編輯器選這個函式按「執行」，就會跳出授權畫面
function authorizeApp() {
  CalendarApp.getDefaultCalendar();
  Calendar.CalendarList.list({ maxResults: 1 });
  UrlFetchApp.fetch('https://api.open-meteo.com/v1/forecast?latitude=0&longitude=0&forecast_days=1');
  PropertiesService.getScriptProperties().getKeys();
  SpreadsheetApp.getActiveSpreadsheet().getName();
}

// 用旅行和地點的內容算出一個短代號，內容一改，代號就會變
function planCode(trip, places) {
  return textCode(JSON.stringify([trip, places]));
}

// 把一段文字變成短短的代碼：文字一樣，代碼就一樣
function textCode(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, text, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(bytes);
}

// 每個旅行有一個自己的日曆（例如「旅行：加州公路旅行」），日曆 ID 存在指令碼屬性裡。
// 每次同步：只新增和刪除有變的活動，沒變的留著（全部重建的話，很容易超過 Google 的速度限制）。
// 你自己在這個日曆裡加的活動不會被刪掉。
// onlyIfChanged = true（自動同步）：行程跟上次同步時一樣的話就跳過
function syncCalendar(tripId, onlyIfChanged) {
  // 用另一把鎖：同步日曆比較慢，這樣同步時不會擋住別人存檔
  var lock = LockService.getUserLock();
  lock.waitLock(60000);
  try {
    return syncCalendarNow(tripId, onlyIfChanged);
  } finally {
    lock.releaseLock();
  }
}

function syncCalendarNow(tripId, onlyIfChanged) {
  var trips = readTable('trips');
  var trip = null;
  for (var i = 0; i < trips.length; i++) {
    if (trips[i].id === tripId) trip = trips[i];
  }
  if (!trip) throw new Error('找不到這個旅行');

  var places = filterByTrip(readTable('places'), tripId);
  var code = planCode(trip, places);
  var props = PropertiesService.getScriptProperties();
  if (onlyIfChanged && props.getProperty('synced_' + tripId) === code) {
    return { skipped: true };
  }

  // 地點沒有座標時才用這個時區；旅行沒設定的話，用你 Google 日曆的時區
  var fallbackZone = trip.timeZone || CalendarApp.getDefaultCalendar().getTimeZone();
  var calendarName = '旅行：' + trip.name;
  var key = 'calendar_' + tripId;
  var calendar = null;
  var savedId = props.getProperty(key);
  if (savedId) {
    calendar = CalendarApp.getCalendarById(savedId);
  }
  if (!calendar) {
    calendar = CalendarApp.createCalendar(calendarName, { timeZone: fallbackZone });
    props.setProperty(key, calendar.getId());
  }
  calendar.setName(calendarName);
  calendar.setTimeZone(fallbackZone);
  var calendarId = calendar.getId();

  // 只同步在旅行日期裡面的地點，備用方案不放進日曆
  var dated = [];
  for (var k = 0; k < places.length; k++) {
    var date = places[k].date;
    if (places[k].category === '備用') continue;
    if (date && date >= trip.start && date <= trip.end) dated.push(places[k]);
  }
  dated.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return Number(a.order || 0) - Number(b.order || 0);
  });

  // 日曆上應該有的活動
  var events = [];
  var done = {};
  var zones = {}; // 這次同步查過的時區
  for (var m = 0; m < dated.length; m++) {
    var place = dated[m];
    if (done[place.id]) continue;
    done[place.id] = true;

    // 交通或住宿：同一個 linkId 的整組合成一個活動（從第一站到最後一站）
    var last = null;
    if (place.linkId) {
      for (var n = m + 1; n < dated.length; n++) {
        if (dated[n].linkId === place.linkId) {
          last = dated[n];
          done[dated[n].id] = true;
        }
      }
    }
    var startZone = timeZoneOf(place, fallbackZone, zones);
    if (last) {
      events.push(groupEvent(place, startZone, last, timeZoneOf(last, fallbackZone, zones)));
    } else {
      events.push(placeEvent(place, startZone));
    }
  }
  updateEvents(calendarId, events);

  props.setProperty('synced_' + tripId, code); // 記住這次同步的是哪個版本
  clearDataCache(); // 網頁要知道日曆已經是新的了

  return {
    count: events.length,
    calendarName: calendarName,
    settingsUrl: 'https://calendar.google.com/calendar/r/settings/calendar/' +
      Utilities.base64EncodeWebSafe(calendar.getId()).replace(/=+$/, '')
  };
}

// 旅伴輸入自己的 Gmail，把他加進這個旅行的日曆（只能看，不能改）
// 如果這個旅行還沒有日曆，會先同步一次建立日曆
function joinCalendar(tripId, email) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Email 格式不對，例如：name@gmail.com');
  }

  var props = PropertiesService.getScriptProperties();
  var key = 'calendar_' + tripId;
  var calendarId = props.getProperty(key);
  var calendar = calendarId ? CalendarApp.getCalendarById(calendarId) : null;
  if (!calendar) {
    syncCalendar(tripId);
    calendarId = props.getProperty(key);
    calendar = CalendarApp.getCalendarById(calendarId);
  }

  try {
    Calendar.Acl.insert(
      { role: 'reader', scope: { type: 'user', value: email } },
      calendarId,
      { sendNotifications: true }
    );
  } catch (e) {
    throw new Error('沒辦法把 ' + email + ' 加進日曆：' + e.message);
  }

  return {
    email: email,
    calendarName: calendar.getName(),
    addUrl: 'https://calendar.google.com/calendar/u/0/r?cid=' +
      Utilities.base64EncodeWebSafe(calendarId).replace(/=+$/, '')
  };
}

// 用地點的座標查它的時區（例如 America/Chicago）。查過的會記在指令碼屬性裡，下次不用再查
// 用的是 Open-Meteo 的免費服務（跟天氣預報同一個），不需要 API key
function timeZoneOf(place, fallback, zones) {
  var lat = parseFloat(place.lat);
  var lng = parseFloat(place.lng);
  if (isNaN(lat) || isNaN(lng)) return fallback;

  var key = 'tz_' + lat.toFixed(2) + '_' + lng.toFixed(2);
  if (zones[key]) return zones[key];
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty(key);
  if (saved) {
    zones[key] = saved;
    return saved;
  }
  try {
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lng +
      '&timezone=auto&forecast_days=1';
    var response = JSON.parse(UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText());
    // 在海上的座標會回傳 GMT，這種就不用
    if (response.timezone && response.timezone !== 'GMT') {
      props.setProperty(key, response.timezone);
      zones[key] = response.timezone;
      return response.timezone;
    }
  } catch (e) {
    // 查不到就用預設的時區
  }
  return fallback;
}

// 當地日期時間加幾分鐘，回傳新的日期和時間（例如 23:30 加 60 分鐘 → 隔天 00:30）
function addMinutes(date, time, minutes) {
  var d = date.split('-');
  var t = time.split(':');
  var ms = Date.UTC(Number(d[0]), Number(d[1]) - 1, Number(d[2]), Number(t[0]), Number(t[1])) + minutes * 60000;
  var result = new Date(ms);
  return {
    date: Utilities.formatDate(result, 'UTC', 'yyyy-MM-dd'),
    time: Utilities.formatDate(result, 'UTC', 'HH:mm')
  };
}

function nextDay(date) {
  return addMinutes(date, '00:00', 24 * 60).date;
}

// 「當地時間」：日期 + 時間 + 時區，Google 日曆會自己換算成看的人所在地的時間
function localTime(date, time, timeZone) {
  return { dateTime: date + 'T' + time + ':00', timeZone: timeZone };
}

function placeLocation(place) {
  if (place.address) return place.address;
  if (place.lat && place.lng) return place.lat + ',' + place.lng;
  return '';
}

// 讓日曆上的活動變成 events 裡的樣子
// 只會動這個 app 建立的活動（有 tripPlanner 標記的），你自己加的活動不會被刪
function updateEvents(calendarId, events) {
  var oldIds = {}; // 內容代碼 → 日曆上已經有的活動
  var removeIds = [];
  var pageToken = null;
  do {
    var page = Calendar.Events.list(calendarId, {
      privateExtendedProperty: 'tripPlanner=yes',
      maxResults: 250,
      pageToken: pageToken
    });
    var items = page.items || [];
    for (var i = 0; i < items.length; i++) {
      var oldCode = items[i].extendedProperties.private.code;
      if (oldCode && !oldIds[oldCode]) {
        oldIds[oldCode] = items[i].id;
      } else {
        removeIds.push(items[i].id);
      }
    }
    pageToken = page.nextPageToken;
  } while (pageToken);

  // 先新增、再刪除：中途出錯的話，日曆上只會多，不會少
  for (var j = 0; j < events.length; j++) {
    var code = textCode(JSON.stringify(events[j]));
    if (oldIds[code]) {
      delete oldIds[code]; // 沒變，留著
      continue;
    }
    events[j].extendedProperties = { private: { tripPlanner: 'yes', code: code } };
    changeEvent(calendarId, events[j], null);
  }
  for (var left in oldIds) removeIds.push(oldIds[left]);
  for (var k = 0; k < removeIds.length; k++) {
    changeEvent(calendarId, null, removeIds[k]);
  }
}

// 新增一個活動，或刪除一個活動。太快被 Google 擋下來的話，等一下再試
function changeEvent(calendarId, event, removeId) {
  var wait = 2000;
  while (true) {
    try {
      if (event) {
        Calendar.Events.insert(event, calendarId);
      } else {
        Calendar.Events.remove(calendarId, removeId);
      }
      return;
    } catch (e) {
      if (!/limits? exceeded/i.test(e.message) || wait > 32000) throw e;
      Utilities.sleep(wait);
      wait = wait * 2;
    }
  }
}

function placeEvent(place, timeZone) {
  var lines = [];
  if (place.category) lines.push(place.category);
  if (place.note) lines.push(place.note);
  if (place.howTo) lines.push('怎麼去：' + place.howTo);
  var event = { summary: place.name, location: placeLocation(place), description: lines.join('\n') };
  // 沒填時間的一般地點是候補行程
  if (!place.time && !place.linkId && place.category !== '住宿') event.summary = '候補：' + place.name;
  if (place.time) {
    // 有結束時間就用它（例如租車 10:00–10:35）；沒有的話預設 1 小時
    // 一組交通（起點→終點）不會走到這裡，它用 groupEvent
    var end = addMinutes(place.date, place.time, 60);
    if (place.endTime && place.endTime > place.time) end = { date: place.date, time: place.endTime };
    event.start = localTime(place.date, place.time, timeZone);
    event.end = localTime(end.date, end.time, timeZone);
  } else {
    event.start = { date: place.date };
    event.end = { date: nextDay(place.date) };
  }
  return event;
}

// 交通或住宿：從第一站到最後一站，開始和結束各自用當地的時區
function groupEvent(from, fromZone, to, toZone) {
  var title = '交通：' + from.name + ' → ' + to.name;
  if (from.category === '住宿') title = '住宿：' + from.name;
  var event = { summary: title, location: placeLocation(from), description: from.note || '' };
  if (from.howTo) event.description += '\n怎麼去：' + from.howTo;
  if (from.time && to.time) {
    event.start = localTime(from.date, from.time, fromZone);
    event.end = localTime(to.date, to.time, toZone);
    // 結束比開始早（填錯了）的話，改成 1 小時
    var startMs = Utilities.parseDate(from.date + ' ' + from.time, fromZone, 'yyyy-MM-dd HH:mm').getTime();
    var endMs = Utilities.parseDate(to.date + ' ' + to.time, toZone, 'yyyy-MM-dd HH:mm').getTime();
    if (endMs <= startMs) {
      var end = addMinutes(from.date, from.time, 60);
      event.end = localTime(end.date, end.time, fromZone);
    }
  } else {
    // 沒有填時間：變成跨越出發到抵達那幾天的全天活動
    event.start = { date: from.date };
    event.end = { date: nextDay(to.date) };
  }
  return event;
}
