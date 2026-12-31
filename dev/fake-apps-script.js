// 本地預覽用：在瀏覽器裡模擬 Google Apps Script，讓 src/Code.gs 可以直接跑。
// 資料存在瀏覽器的 localStorage，不會碰到真正的 Google Sheets。

(function () {
  var STORAGE_KEY = 'fake-sheets-v1';

  // 每個分頁每一欄的顯示格式，跟真正的 Google Sheets 設定一樣
  var FORMATS = {
    '旅行': ['text', 'text', 'date', 'date', 'text', 'text', 'text'],
    '地點': ['text', 'text', 'text', 'text', 'coord', 'coord', 'text', 'date', 'int', 'time', 'text', 'text', 'time', 'text'],
    '費用': ['text', 'text', 'date', 'text', 'text', 'money', 'text', 'text', 'money', 'text'],
    '行李': ['text', 'text', 'text', 'text', 'text', 'check']
  };

  function sampleData() {
    var tripId = 'trip-demo';
    var today = new Date();
    function day(offset) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      var m = String(d.getMonth() + 1);
      var dd = String(d.getDate());
      if (m.length < 2) m = '0' + m;
      if (dd.length < 2) dd = '0' + dd;
      return d.getFullYear() + '-' + m + '-' + dd;
    }
    return {
      '旅行': [[tripId, '東京五天', day(3), day(7), '小明, 小華, 阿美', 'JPY', 'Asia/Tokyo']],
      '地點': [
        ['p1', tripId, '淺草寺', '東京都台東區淺草2-3-1', 35.714765, 139.796655, '景點', day(3), 1, '09:00', ''],
        ['p2', tripId, '東京晴空塔', '東京都墨田區押上1-1-2', 35.710063, 139.8107, '景點', day(3), 2, '13:00', '先在網上買票'],
        ['p3', tripId, '明治神宮', '東京都澀谷區代代木神園町1-1', 35.676398, 139.699326, '景點', day(4), 1, '10:00', ''],
        ['p4', tripId, '澀谷十字路口', '東京都澀谷區道玄坂2', 35.659482, 139.700553, '景點', day(4), 2, '', ''],
        ['p5', tripId, '築地場外市場', '東京都中央區築地4', 35.665498, 139.770622, '餐廳', '', 0, '', '早餐']
      ],
      '費用': [
        ['e1', tripId, day(3), '晚餐 拉麵', '餐飲', 4500, '小明', '小明, 小華, 阿美', 3000],
        ['e2', tripId, day(3), '晴空塔門票', '門票', 9000, '小華', '小明, 小華, 阿美'],
        ['e3', tripId, day(4), '計程車', '交通', 2400, '阿美', '小華, 阿美']
      ],
      '行李': [
        ['k1', tripId, '證件', '護照', '', true],
        ['k2', tripId, '電子產品', '行動電源', '小明', false]
      ]
    };
  }

  var data;
  try {
    data = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (e) {
    data = null;
  }
  if (!data) {
    data = sampleData();
  }

  // 模擬全新的空白試算表（一個分頁都沒有），在 Console 輸入 emptySpreadsheet() 再重新整理
  window.emptySpreadsheet = function () {
    data = {};
    persist();
  };

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  // 模擬 Google Sheets 把輸入的文字轉成數字或日期
  function displayValue(value, format) {
    if (value === '' || value === null || value === undefined) {
      if (format === 'check') return 'FALSE';
      return '';
    }
    if (format === 'check') return value === true ? 'TRUE' : 'FALSE';
    if (format === 'coord') return Number(value).toFixed(6);
    if (format === 'money') return Number(value).toFixed(2);
    if (format === 'int') return String(Math.round(Number(value)));
    return String(value);
  }

  function FakeRange(sheet, row, column, numRows, numColumns) {
    this.sheet = sheet;
    this.row = row;
    this.column = column;
    this.numRows = numRows || 1;
    this.numColumns = numColumns || 1;
  }
  FakeRange.prototype.getDisplayValues = function () {
    var rows = data[this.sheet.name];
    var formats = FORMATS[this.sheet.name];
    var result = [];
    for (var r = 0; r < this.numRows; r++) {
      var source = rows[this.row - 2 + r] || [];
      var line = [];
      for (var c = 0; c < this.numColumns; c++) {
        var col = this.column - 1 + c;
        line.push(displayValue(source[col], formats[col]));
      }
      result.push(line);
    }
    return result;
  };
  FakeRange.prototype.setFontWeight = function () { return this; };
  FakeRange.prototype.setNumberFormat = function () { return this; };
  FakeRange.prototype.getDisplayValue = function () {
    return this.getDisplayValues()[0][0];
  };
  FakeRange.prototype.setValues = function (values) {
    var rows = data[this.sheet.name];
    for (var r = 0; r < values.length; r++) {
      var index = this.row - 2 + r;
      if (index < 0) continue; // 第一列是標題，不存
      while (rows.length <= index) rows.push([]);
      for (var c = 0; c < values[r].length; c++) {
        rows[index][this.column - 1 + c] = values[r][c];
      }
    }
    persist();
  };

  function FakeSheet(name) {
    this.name = name;
  }
  FakeSheet.prototype.getLastRow = function () {
    return data[this.name].length + 1;
  };
  FakeSheet.prototype.getRange = function (row, column, numRows, numColumns) {
    return new FakeRange(this, row, column, numRows, numColumns);
  };
  FakeSheet.prototype.setFrozenRows = function () {};
  FakeSheet.prototype.getMaxRows = function () { return 1000; };
  FakeSheet.prototype.appendRow = function (values) {
    data[this.name].push(values.slice());
    persist();
  };
  FakeSheet.prototype.deleteRow = function (row) {
    data[this.name].splice(row - 2, 1);
    persist();
  };

  window.SpreadsheetApp = {
    getActiveSpreadsheet: function () {
      return {
        getSheetByName: function (name) {
          return data[name] ? new FakeSheet(name) : null;
        },
        insertSheet: function (name) {
          if (data[name]) throw new Error('已經有這個分頁：' + name);
          data[name] = [];
          persist();
          return new FakeSheet(name);
        }
      };
    }
  };

  window.Utilities = {
    // 預覽只要「內容一樣，結果就一樣」，不用真的算 MD5
    DigestAlgorithm: { MD5: 'MD5' },
    Charset: { UTF_8: 'UTF_8' },
    computeDigest: function (algorithm, text) { return text; },
    base64Encode: function (text) { return text; },
    sleep: function (ms) { window.fakeSleeps = (window.fakeSleeps || 0) + ms; },
    getUuid: function () {
      return 'id-' + Math.random().toString(16).slice(2) + Date.now().toString(16);
    },
    // 只做本地預覽需要的部分：把「yyyy-MM-dd HH:mm」變成時間，並記下原本的文字和時區
    parseDate: function (text, timeZone) {
      var parts = text.split(/[- :]/);
      var guess = Date.UTC(+parts[0], +parts[1] - 1, +parts[2], +(parts[3] || 0), +(parts[4] || 0));
      // 換算那個時區的時差
      var wall = new Date(new Date(guess).toLocaleString('en-US', { timeZone: timeZone || 'UTC' }) + ' UTC').getTime();
      var d = new Date(guess - (wall - guess));
      d.label = text + ' (' + timeZone + ')';
      return d;
    },
    // 只支援 UTC 和 yyyy-MM-dd / HH:mm
    formatDate: function (date, timeZone, pattern) {
      var iso = date.toISOString();
      if (pattern === 'yyyy-MM-dd') return iso.slice(0, 10);
      if (pattern === 'HH:mm') return iso.slice(11, 16);
      return iso;
    },
    base64EncodeWebSafe: function (text) {
      return btoa(text).replace(/\+/g, '-').replace(/\//g, '_');
    }
  };

  window.Session = { getScriptTimeZone: function () { return 'Asia/Taipei'; } };

  // 假的 Google 日曆：活動存在記憶體裡，用 window.fakeCalendars 可以查看
  var properties = {};
  window.PropertiesService = {
    getScriptProperties: function () {
      return {
        getProperty: function (key) { return properties[key] || null; },
        setProperty: function (key, value) { properties[key] = value; },
        getProperties: function () { return Object.assign({}, properties); }
      };
    }
  };
  window.fakeCalendars = {};
  function FakeEvent(calendar, title, start, end, options, allDay) {
    this.calendar = calendar;
    this.title = title;
    this.start = start && start.label ? start.label : String(start);
    this.end = end && end.label ? end.label : (end ? String(end) : '');
    this.location = options ? options.location : '';
    this.description = options ? options.description : '';
    this.allDay = allDay;
    this.tags = {};
  }
  FakeEvent.prototype.setTag = function (k, v) { this.tags[k] = v; };
  FakeEvent.prototype.getTag = function (k) { return this.tags[k] || null; };
  FakeEvent.prototype.deleteEvent = function () {
    var list = this.calendar.events;
    list.splice(list.indexOf(this), 1);
  };
  function FakeCalendar(id, name, options) {
    this.id = id;
    this.name = name;
    this.timeZone = options ? options.timeZone : '';
    this.events = [];
  }
  FakeCalendar.prototype.getId = function () { return this.id; };
  FakeCalendar.prototype.setName = function (n) { this.name = n; };
  FakeCalendar.prototype.setTimeZone = function (t) { this.timeZone = t; };
  FakeCalendar.prototype.getEvents = function () { return this.events.slice(); };
  FakeCalendar.prototype.createEvent = function (title, start, end, options) {
    var e = new FakeEvent(this, title, start, end, options, false);
    this.events.push(e);
    return e;
  };
  FakeCalendar.prototype.createAllDayEvent = function (title, start, endOrOptions, options) {
    var end = endOrOptions instanceof Date ? endOrOptions : null;
    var e = new FakeEvent(this, title, start, end, end ? options : endOrOptions, true);
    this.events.push(e);
    return e;
  };
  // 假的 Calendar 進階服務：記下分享給誰
  // 假的時區查詢：用經度大概猜（只給本地預覽用）
  window.UrlFetchApp = {
    fetch: function (url) {
      var lng = Number((url.match(/longitude=([-0-9.]+)/) || [])[1]);
      var zone = 'GMT';
      if (lng < -114) zone = 'America/Los_Angeles';
      else if (lng < -101) zone = 'America/Denver';
      else if (lng < -84) zone = 'America/Chicago';
      else if (lng < -60) zone = 'America/New_York';
      else if (lng > 100 && lng < 123) zone = 'Asia/Taipei';
      else if (lng >= 123 && lng < 150) zone = 'Asia/Tokyo';
      return { getContentText: function () { return JSON.stringify({ timezone: zone }); } };
    }
  };

  window.Calendar = {
    CalendarList: { list: function () { return { items: [] }; } },
    Events: {
      list: function (calendarId, options) {
        var cal = window.fakeCalendars[calendarId];
        var items = [];
        for (var i = 0; i < cal.events.length; i++) {
          var e = cal.events[i];
          if (e.extendedProperties && e.extendedProperties.private.tripPlanner === 'yes') items.push(e);
        }
        return { items: items };
      },
      insert: function (event, calendarId) {
        window.fakeInserts = (window.fakeInserts || 0) + 1;
        if (window.fakeLimit > 0) {
          window.fakeLimit = window.fakeLimit - 1;
          throw new Error('Rate Limit Exceeded');
        }
        var cal = window.fakeCalendars[calendarId];
        event.id = 'ev-' + Math.random().toString(16).slice(2);
        cal.events.push(event);
        return event;
      },
      remove: function (calendarId, eventId) {
        var cal = window.fakeCalendars[calendarId];
        for (var i = 0; i < cal.events.length; i++) {
          if (cal.events[i].id === eventId) {
            cal.events.splice(i, 1);
            return;
          }
        }
      }
    },
    Acl: {
      insert: function (rule, calendarId) {
        var cal = window.fakeCalendars[calendarId];
        if (!cal) throw new Error('Not Found');
        cal.acl = cal.acl || [];
        cal.acl.push(rule.scope.value + ':' + rule.role);
        return rule;
      }
    }
  };
  FakeCalendar.prototype.getName = function () { return this.name; };

  window.CalendarApp = {
    createCalendar: function (name, options) {
      var id = 'cal-' + Object.keys(window.fakeCalendars).length + '@group.calendar.google.com';
      window.fakeCalendars[id] = new FakeCalendar(id, name, options);
      return window.fakeCalendars[id];
    },
    getCalendarById: function (id) { return window.fakeCalendars[id] || null; },
    getDefaultCalendar: function () { return { getTimeZone: function () { return 'America/Chicago'; } }; }
  };

  // 假的快取：用 window.fakeCache 可以查看
  window.fakeCache = {};
  window.CacheService = {
    getScriptCache: function () {
      return {
        get: function (key) { return window.fakeCache[key] || null; },
        put: function (key, value) { window.fakeCache[key] = value; },
        getAll: function (keys) {
          var found = {};
          for (var i = 0; i < keys.length; i++) {
            if (window.fakeCache[keys[i]] !== undefined) found[keys[i]] = window.fakeCache[keys[i]];
          }
          return found;
        },
        putAll: function (values) {
          for (var key in values) window.fakeCache[key] = values[key];
        },
        remove: function (key) { delete window.fakeCache[key]; }
      };
    }
  };

  // 本地預覽沒有 Google 翻譯：每一行前面加「EN:」、中文換成 word，假裝翻好了
  window.LanguageApp = {
    translate: function (text, from, to) {
      var lines = String(text).split('\n');
      var result = [];
      for (var i = 0; i < lines.length; i++) {
        result.push(String(to).toUpperCase() + ': ' + lines[i].replace(/[\u3400-\u9fff]+/g, 'word'));
      }
      return result.join('\n');
    }
  };

  window.LockService = {
    getScriptLock: function () {
      return { waitLock: function () {}, releaseLock: function () {} };
    },
    getUserLock: function () {
      return { waitLock: function () {}, releaseLock: function () {} };
    }
  };

  // 本地預覽沒有 Google 的地理編碼服務，用幾個固定的地點代替
  var FAKE_PLACES = [
    { name: '東京鐵塔', address: '日本東京都港區芝公園4-2-8', lat: 35.658581, lng: 139.745433 },
    { name: '上野公園', address: '日本東京都台東區上野公園', lat: 35.714765, lng: 139.773599 },
    { name: '新宿御苑', address: '日本東京都新宿區內藤町11', lat: 35.685176, lng: 139.710052 },
    { name: '台北101', address: '台灣台北市信義區信義路五段7號', lat: 25.033964, lng: 121.564468 }
  ];
  window.Maps = {
    newGeocoder: function () {
      return {
        setLanguage: function () { return this; },
        geocode: function (query) {
          var results = [];
          for (var i = 0; i < FAKE_PLACES.length; i++) {
            var p = FAKE_PLACES[i];
            if (p.name.indexOf(query) !== -1 || query.indexOf(p.name) !== -1 || query === '*') {
              results.push({
                formatted_address: p.address,
                address_components: [{ long_name: p.name, types: ['point_of_interest'] }],
                geometry: { location: { lat: p.lat, lng: p.lng } }
              });
            }
          }
          return { status: results.length > 0 ? 'OK' : 'ZERO_RESULTS', results: results };
        }
      };
    },
    // 模擬路線：用直線距離大概估一個時間
    newDirectionFinder: function () {
      var from, to, mode;
      return {
        setLanguage: function () { return this; },
        setOrigin: function (lat, lng) { from = [lat, lng]; return this; },
        setDestination: function (lat, lng) { to = [lat, lng]; return this; },
        setMode: function (value) { mode = value; return this; },
        setArrive: function (value) { window.fakeArrive = value; return this; },
        getDirections: function () {
          var km = Math.sqrt(Math.pow(from[0] - to[0], 2) + Math.pow(from[1] - to[1], 2)) * 111;
          var speed = { walking: 12, driving: 2, transit: 3 }[mode];
          var minutes = Math.round(km * speed) + 1;
          var step = { duration: { value: minutes * 60 } };
          if (mode === 'transit') {
            step.transit_details = {
              line: { short_name: '7', vehicle: { name: '公車', type: 'BUS' }, agencies: [{ name: 'Metrobus' }] },
              departure_stop: { name: 'A 站', location: { lat: from[0] + 0.05, lng: from[1] } },
              arrival_stop: { name: 'B 站', location: { lat: to[0], lng: to[1] } }
            };
          }
          return {
            status: 'OK',
            routes: [{
              legs: [{
                duration: { value: minutes * 60, text: minutes + ' 分鐘' },
                distance: { text: km.toFixed(1) + ' 公里' },
                steps: [step]
              }]
            }]
          };
        }
      };
    }
  };

  // 模擬 google.script.run：呼叫 Code.gs 裡的函式，稍微延遲一下，像真的網路請求
  function makeRunner(onSuccess, onFailure) {
    var runner = {
      withSuccessHandler: function (f) { return makeRunner(f, onFailure); },
      withFailureHandler: function (f) { return makeRunner(onSuccess, f); }
    };
    var names = ['getData', 'getStartData', 'saveItem', 'saveItems', 'updateItems', 'syncCalendar', 'joinCalendar', 'replaceGroup', 'deleteItem', 'savePlaceOrder', 'addPackingTemplate', 'searchPlaces', 'getRoutes', 'translateTexts'];
    names.forEach(function (name) {
      runner[name] = function () {
        var args = JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments)));
        setTimeout(function () {
          var result;
          try {
            result = window[name].apply(null, args);
          } catch (error) {
            if (onFailure) onFailure(error);
            return;
          }
          if (onSuccess) onSuccess(JSON.parse(JSON.stringify(result)));
        }, 250);
      };
    });
    return runner;
  }

  window.google = { script: {} };
  Object.defineProperty(window.google.script, 'run', {
    get: function () { return makeRunner(null, null); }
  });

  // 模擬讀和改網址後面的 #…
  window.google.script.url = {
    getLocation: function (callback) {
      setTimeout(function () {
        callback({ parameter: {}, hash: window.location.hash.slice(1) });
      }, 100);
    }
  };
  window.google.script.history = {
    replace: function (state, params, hash) {
      window.history.replaceState(state, '', '#' + hash);
    }
  };

  window.resetFakeData = function () {
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  };
})();
