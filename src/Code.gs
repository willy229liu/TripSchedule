// 旅行規劃 App 的後端（Google Apps Script）
// 資料都存在這個 Google Sheets 的四個分頁裡。
// 每個分頁的欄位順序要跟下面 fields 的順序一樣。

// 下面這行讓程式只能存取「這一個」表格，不能存取你 Google Drive 裡的其他表格
/** @OnlyCurrentDoc */

var TABLES = {
  trips: {
    sheet: '旅行',
    fields: ['id', 'name', 'start', 'end', 'members', 'currency', 'timeZone']
  },
  places: {
    sheet: '地點',
    fields: ['id', 'tripId', 'name', 'address', 'lat', 'lng', 'category', 'date', 'order', 'time', 'note', 'linkId']
  },
  expenses: {
    sheet: '費用',
    fields: ['id', 'tripId', 'date', 'title', 'category', 'amount', 'payer', 'sharedBy', 'received']
  },
  packing: {
    sheet: '行李',
    fields: ['id', 'tripId', 'category', 'item', 'owner', 'done']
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
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('旅行規劃')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------- 讀取資料 ----------

function getSheet(tableName) {
  var sheetName = TABLES[tableName].sheet;
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('找不到分頁：' + sheetName);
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
function getData(tripId) {
  var trips = readTable('trips');

  var found = false;
  for (var i = 0; i < trips.length; i++) {
    if (trips[i].id === tripId) {
      found = true;
    }
  }
  if (!found) {
    tripId = '';
    if (trips.length > 0) {
      tripId = trips[0].id;
    }
  }

  var data = {
    trips: trips,
    tripId: tripId,
    places: [],
    expenses: [],
    packing: []
  };
  if (tripId !== '') {
    data.places = filterByTrip(readTable('places'), tripId);
    data.expenses = filterByTrip(readTable('expenses'), tripId);
    data.packing = filterByTrip(readTable('packing'), tripId);
  }
  return data;
}

// ---------- 寫入資料 ----------

// 同一時間只讓一個人寫入，避免兩個人同時改時資料錯亂
function withLock(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return work();
  } finally {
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
function saveItem(tableName, item) {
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

    var tripId = item.tripId;
    if (tableName === 'trips') {
      tripId = item.id;
    }
    return getData(tripId);
  });
}

// 一次新增好幾筆資料（例如交通的起點和終點），全部寫完才回傳
// linkTogether 是 true 的話，這幾筆會共用一個 linkId，刪除其中一筆時會一起刪除
function saveItems(tableName, items, linkTogether) {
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
    return getData(tripId);
  });
}

// 刪除一筆資料。刪除旅行時，也會刪掉它的地點、費用和行李
function deleteItem(tableName, id, tripId) {
  return withLock(function () {
    var row = findRow(tableName, id);
    if (row !== -1) {
      if (tableName === 'places') {
        deleteLinkedPlaces(row);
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

// 刪除一個地點；如果它是交通的起點或終點，連同另一站一起刪除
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
function searchPlaces(query) {
  var response = Maps.newGeocoder().setLanguage('zh-TW').geocode(query);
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

// ---------- 同步到 Google 日曆 ----------
// 第一次用日曆功能前，在 Apps Script 編輯器選這個函式按「執行」，就會跳出授權畫面
function authorizeApp() {
  CalendarApp.getDefaultCalendar();
  PropertiesService.getScriptProperties().getKeys();
  SpreadsheetApp.getActiveSpreadsheet().getName();
}

// 每個旅行有一個自己的日曆（例如「旅行：加州公路旅行」），日曆 ID 存在指令碼屬性裡。
// 每次同步：先刪掉這個 app 之前建立的活動，再依照目前的行程重新建立。
// 你自己在這個日曆裡加的活動不會被刪掉。
function syncCalendar(tripId) {
  return withLock(function () {
    var trips = readTable('trips');
    var trip = null;
    for (var i = 0; i < trips.length; i++) {
      if (trips[i].id === tripId) trip = trips[i];
    }
    if (!trip) throw new Error('找不到這個旅行');
    if (!trip.timeZone) throw new Error('請先在「編輯旅行」設定時區');

    var calendarName = '旅行：' + trip.name;
    var props = PropertiesService.getScriptProperties();
    var key = 'calendar_' + tripId;
    var calendar = null;
    var savedId = props.getProperty(key);
    if (savedId) {
      calendar = CalendarApp.getCalendarById(savedId);
    }
    if (!calendar) {
      calendar = CalendarApp.createCalendar(calendarName, { timeZone: trip.timeZone });
      props.setProperty(key, calendar.getId());
    }
    calendar.setName(calendarName);
    calendar.setTimeZone(trip.timeZone);

    // 刪掉之前同步的活動（有 tripPlanner 標記的）
    var oldEvents = calendar.getEvents(new Date(2000, 0, 1), new Date(2100, 0, 1));
    for (var j = 0; j < oldEvents.length; j++) {
      if (oldEvents[j].getTag('tripPlanner') === 'yes') {
        oldEvents[j].deleteEvent();
      }
    }

    // 只同步在旅行日期裡面的地點
    var places = filterByTrip(readTable('places'), tripId);
    var dated = [];
    for (var k = 0; k < places.length; k++) {
      var date = places[k].date;
      if (date && date >= trip.start && date <= trip.end) dated.push(places[k]);
    }
    dated.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return Number(a.order || 0) - Number(b.order || 0);
    });

    var count = 0;
    var done = {};
    for (var m = 0; m < dated.length; m++) {
      var place = dated[m];
      if (done[place.id]) continue;
      done[place.id] = true;

      // 交通：找同一個 linkId 的另一站，合成一個活動
      var other = null;
      if (place.linkId) {
        for (var n = m + 1; n < dated.length; n++) {
          if (dated[n].linkId === place.linkId) other = dated[n];
        }
      }
      if (other) {
        done[other.id] = true;
        createTransportEvent(calendar, trip.timeZone, place, other);
      } else {
        createPlaceEvent(calendar, trip.timeZone, place);
      }
      count++;
    }

    return {
      count: count,
      calendarName: calendarName,
      settingsUrl: 'https://calendar.google.com/calendar/r/settings/calendar/' +
        Utilities.base64EncodeWebSafe(calendar.getId()).replace(/=+$/, '')
    };
  });
}

// 把「2026-12-15」和「15:00」換成那個時區的時間
function toDateTime(date, time, timeZone) {
  return Utilities.parseDate(date + ' ' + time, timeZone, 'yyyy-MM-dd HH:mm');
}

// 全天活動只看日期，用指令碼的時區換算就好
function toDay(date) {
  return Utilities.parseDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function addDays(day, days) {
  return new Date(day.getTime() + days * 24 * 60 * 60 * 1000);
}

function placeLocation(place) {
  if (place.address) return place.address;
  if (place.lat && place.lng) return place.lat + ',' + place.lng;
  return '';
}

function createPlaceEvent(calendar, timeZone, place) {
  var lines = [];
  if (place.category) lines.push(place.category);
  if (place.note) lines.push(place.note);
  var options = { location: placeLocation(place), description: lines.join('\n') };
  var event;
  if (place.time) {
    // 有時間的行程：預設 1 小時
    var start = toDateTime(place.date, place.time, timeZone);
    var end = new Date(start.getTime() + 60 * 60 * 1000);
    event = calendar.createEvent(place.name, start, end, options);
  } else {
    event = calendar.createAllDayEvent(place.name, toDay(place.date), options);
  }
  event.setTag('tripPlanner', 'yes');
}

function createTransportEvent(calendar, timeZone, from, to) {
  var title = '交通：' + from.name + ' → ' + to.name;
  var options = { location: placeLocation(from), description: from.note || '' };
  var event;
  if (from.time && to.time) {
    var start = toDateTime(from.date, from.time, timeZone);
    var end = toDateTime(to.date, to.time, timeZone);
    if (end.getTime() <= start.getTime()) end = new Date(start.getTime() + 60 * 60 * 1000);
    event = calendar.createEvent(title, start, end, options);
  } else {
    // 沒有填時間：變成跨越出發到抵達那幾天的全天活動
    event = calendar.createAllDayEvent(title, toDay(from.date), addDays(toDay(to.date), 1), options);
  }
  event.setTag('tripPlanner', 'yes');
}
