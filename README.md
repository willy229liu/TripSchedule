# 旅行規劃 App（Google Sheets + Apps Script）

一個放在 Google Apps Script 上的旅行規劃網頁 app。功能參考了開源專案 TREK 的設計，但程式碼是自己寫的，沒有用到 TREK 的程式碼。資料全部存在你自己的 Google Sheets 裡。

手機和電腦都能用：
- **電腦**：左邊是清單，右邊是地圖
- **手機**：底部有分頁列（行程 / 地圖 / 費用 / 行李），表單從底部彈出

## 功能

| 分頁 | 功能 |
|---|---|
| 行程 | 搜尋地點（用 Google 的地理編碼，不需要 API key）、按天安排行程、拖放調整順序（手機用 ▲▼ 按鈕）、每天的天氣預報、一鍵用 Google Maps 開啟當天路線。「新增交通」可以一次加入起點和終點兩站（可以跨天，例如紅眼班機），兩站會連動，刪除一站另一站也會一起刪除 |
| 地圖 | 每天用不同顏色顯示地點，所有行程依順序連線並用箭頭標出方向：同一天是實線，前一天最後一站到隔天第一站是虛線。灰色是還沒安排的地點 |
| 費用 | 記錄誰付款、誰分攤、付款人已經收回多少，算出每人已付和應付的金額，並建議怎麼還錢最省事 |
| 日曆 | 按頁首的「📅 日曆」，把行程同步到一個專屬的 Google 日曆（例如「旅行：加州公路旅行」），可以分享給旅伴。有時間的行程是 1 小時的活動，沒有時間的是全天活動，交通的起點到終點合成一個活動。再按一次會更新，你自己在那個日曆加的活動不會被刪掉 |
| 行李 | 分類清單、負責人、勾選進度，可以一鍵載入常用清單 |

其他：
- 可以建立多個旅行，每個旅行有自己的日期和成員
- 每 60 秒自動更新一次，可以看到同行朋友的修改

## 檔案

```
src/Code.gs            後端：讀寫 Google Sheets、搜尋地點
src/Index.html         網頁介面（HTML + CSS + JavaScript 都在這個檔案裡）
src/appsscript.json    Apps Script 的設定（時區、網頁 app 權限）
dev/fake-apps-script.js  本地預覽用：在瀏覽器裡模擬 Google Sheets
dev/build-preview.py     產生本地預覽頁面
```

## 資料表格

資料存在 Google Sheets「旅行規劃」裡，有四個分頁：

| 分頁 | 欄位 |
|---|---|
| 旅行 | ID、名稱、開始日期、結束日期、成員、貨幣、時區 |
| 地點 | ID、旅行ID、名稱、地址、緯度、經度、分類、日期、順序、時間、備註、交通連結（同一趟交通的起點和終點會有一樣的值） |
| 費用 | ID、旅行ID、日期、項目、分類、金額、付款人、分攤人、已收金額 |
| 行李 | ID、旅行ID、分類、物品、負責人、已準備 |

注意：
- **不要改分頁名稱，也不要調換欄位順序**，程式是按照欄位的位置讀資料的
- ID 欄是程式自動產生的，不要手動修改
- 你可以直接在表格裡修改其他內容，網頁重新整理後就會看到

## 部署步驟

### 1. 把程式碼放進 Apps Script

1. 打開 Google Sheets「旅行規劃」
2. 點選單 **擴充功能 → Apps Script**，會打開一個新分頁
3. 左邊有一個 `程式碼.gs`（或 `Code.gs`）。把裡面的內容全部刪掉，貼上 `src/Code.gs` 的內容
4. 點左邊「檔案」旁邊的 **＋ → HTML**，名稱輸入 `Index`（不用打 `.html`），把內容全部換成 `src/Index.html` 的內容
5. （可選）點左邊的齒輪「專案設定」，勾選 **在編輯器中顯示「appsscript.json」資訊清單檔案**，回到編輯器，把 `appsscript.json` 的內容換成 `src/appsscript.json`
6. 按 **儲存**（Ctrl+S 或 Cmd+S）

### 2. 發佈成網頁 app

1. 右上角點 **部署 → 新增部署作業**
2. 點「選取類型」旁邊的齒輪，選 **網頁應用程式**
3. 設定：
   - **執行身分**：我
   - **誰可以存取**：所有擁有 Google 帳戶的使用者（只想自己用就選「只有我自己」，並把 `src/appsscript.json` 的 `access` 改成 `MYSELF`）
4. 按 **部署**
5. 第一次會要求授權：選你的 Google 帳號。如果看到「Google 尚未驗證這個應用程式」，點 **進階 → 前往「…」（不安全）**。這是你自己寫的程式，所以 Google 沒有審核過，這是正常的
6. 部署完成後會給你一個網址（`https://script.google.com/macros/s/.../exec`），打開就是 app

### 3. 在手機上使用

用手機瀏覽器打開上面的網址，然後：
- **iPhone（Safari）**：按分享按鈕 → **加入主畫面**
- **Android（Chrome）**：按右上角選單 → **加到主畫面**

之後就可以像 app 一樣從主畫面打開。

## 更新程式碼

### 方法一：用 clasp（推薦）

[clasp](https://github.com/google/clasp) 是 Google 的指令列工具，可以直接把 `src/` 裡的檔案上傳到 Apps Script，不用複製貼上。

第一次使用要先設定：
1. 安裝 Node.js，然後安裝 clasp（不需要 `sudo`）：
   ```bash
   npm install -g --prefix ~/.local @google/clasp
   ```
   （`~/.local/bin` 要在你的 PATH 裡）
2. 打開 https://script.google.com/home/usersettings ，把 **Google Apps Script API** 打開
3. 登入，會打開瀏覽器讓你授權：
   ```bash
   clasp login
   ```
4. 在專案資料夾建立 `.clasp.json`（已經在 `.gitignore` 裡，不會被 commit）。`scriptId` 在 Apps Script 編輯器的「專案設定」裡可以找到：
   ```json
   { "scriptId": "你的 scriptId", "rootDir": "src" }
   ```

之後每次改完程式碼：
```bash
clasp push --force
clasp deployments
clasp deploy -i <部署作業 ID> -d "這次改了什麼"
```
- `clasp push` 會用 `src/` 的內容**取代**整個 Apps Script 專案（`--force` 表示 `appsscript.json` 有改動時不再詢問）
- `clasp deployments` 會列出部署作業 ID，選後面有版本號（例如 `@2`）的那個，不要選 `@HEAD`
- `clasp deploy` 一定要加 `-i <部署作業 ID>`，這樣網址不會變。不加的話會產生一個新的網址

要把線上的程式碼抓回來看，可以用 `clasp pull`。它會覆蓋 `src/` 裡的檔案，有沒有 commit 的修改要先 commit。

**注意**：`src/appsscript.json` 裡的 `webapp.access` 決定誰能打開網站。現在設成 `ANYONE`（所有擁有 Google 帳戶的使用者）。如果改成 `MYSELF`，部署後朋友就打不開了。

### 方法二：手動貼上

1. 把新的內容貼到 Apps Script 編輯器，儲存
2. **部署 → 管理部署作業** → 點鉛筆圖示 → 「版本」選 **新版本** → 部署

這樣網址不會變。如果你選的是「新增部署作業」，會產生一個新的網址。

想先試試看再正式發佈，可以用 **部署 → 測試部署作業**，它會給你一個永遠是最新程式碼的測試網址（只有你自己能打開）。

## 分享給同行的朋友

有兩種方式，差別在於「用誰的權限讀寫表格」：

| 方式 | 設定 | 好處 | 要注意 |
|---|---|---|---|
| A. 用你的權限 | 執行身分：**我**；誰可以存取：**所有擁有 Google 帳戶的使用者** | 朋友不需要表格的權限，最簡單 | 任何拿到網址的人（有 Google 帳號）都能看和修改資料，網址不要外流 |
| B. 用朋友自己的權限 | 執行身分：**存取網頁應用程式的使用者**；誰可以存取：**所有擁有 Google 帳戶的使用者** | 只有你分享了表格的人才能用 | 要先把 Google Sheets 分享給朋友（編輯權限），朋友第一次打開時要自己授權 |

改完設定記得按「部署」發佈新版本。

## 本地預覽（不用部署就能測試）

`dev/` 裡的工具會在瀏覽器裡模擬 Google Sheets，直接跑真正的 `Code.gs`。資料存在瀏覽器裡，不會改到你的 Google Sheets。

```bash
python3 dev/build-preview.py
```

```bash
python3 -m http.server 8000 --directory dev
```

然後用瀏覽器打開 http://localhost:8000/preview.html

說明：
- 預覽裡已經有一個「東京五天」的範例旅行
- 本地預覽不能用 Google 的地點搜尋，只能搜到幾個固定的地點：東京鐵塔、上野公園、新宿御苑、台北101
- 想清除預覽資料，在瀏覽器的開發者工具 Console 輸入 `resetFakeData()`
- 每次改了 `src/` 裡的檔案，要重新執行 `build-preview.py`

## 用到的免費服務

| 服務 | 用途 | 限制 |
|---|---|---|
| Google Apps Script `Maps.newGeocoder()` | 搜尋地點 | 每天有使用次數上限（一般帳號大約一千次左右），個人使用很難用完 |
| OpenStreetMap | 地圖圖磚 | 免費，適合個人和小量使用 |
| Leaflet | 地圖程式庫 | 開源免費 |
| Open-Meteo | 天氣預報 | 免費、不用 key，只有未來 16 天的預報 |

## 目前的限制

- 不是真正的即時同步：每 60 秒自動更新一次，或切換旅行時更新
- 手機上不能用手指拖放，要用 ▲▼ 按鈕移動地點（在最上面按 ▲ 會移到前一天，在最下面按 ▼ 會移到下一天）
- 沒有離線模式，需要網路
- 費用只支援一種貨幣（每個旅行設定一種）
