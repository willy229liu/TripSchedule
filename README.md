# 旅行規劃 App（Google Sheets + Apps Script）

一個放在 Google Apps Script 上的旅行規劃網頁 app。功能參考了開源專案 TREK 的設計，但程式碼是自己寫的，沒有用到 TREK 的程式碼。資料全部存在你自己的 Google Sheets 裡。

手機和電腦都能用：
- **電腦**：左邊是清單，右邊是地圖
- **手機**：底部有分頁列（行程 / 地圖 / 費用 / 行李），表單從底部彈出

想在自己的 Google 帳號上架一個，看下面的「[安裝](#安裝在你自己的-google-帳號上架一個)」。

> **English:** A trip planner web app (itinerary, map, shared costs, packing list, Google Calendar sync) that runs free on Google Sheets + Apps Script. The interface has a Chinese/English switch (add `?lang=en` to the URL). Easiest setup: [make a copy of the template](https://docs.google.com/spreadsheets/d/1EXebn2kEtEhgZFPK8uF8Nr2z7Ea5MFFmhA9AyH-et3k/copy) (the code comes with it), then in your copy open Extensions → Apps Script → Deploy → New deployment → Web app (Execute as: Me). Or set it up by hand: create a blank Google Sheet → Extensions → Apps Script → paste `src/Code.gs`, add an HTML file named `Index` with `src/Index.html`, show and replace `appsscript.json` with `src/appsscript.json` (required for calendar sync) → Deploy → New deployment → Web app. The four data tabs are created automatically the first time you open the app. Or use [clasp](https://github.com/google/clasp): see “方式 B” below for the commands.

## 功能

| 分頁 | 功能 |
|---|---|
| 行程 | 搜尋地點（用 Google 的地理編碼，不需要 API key）、按天安排行程（每天自動照時間排序，住宿是當天最後一站（用「🛏 今晚住宿」隔開，時間顯示成「最早入住」）；沒填時間的地點是「候補行程」，放在當天最尾巴，地圖上標「候」、不連線；電腦版可以把地點拖到另一天，手機在編輯地點時改「哪一天」）、每天的天氣預報（用當晚住宿的位置，沒有住宿就用當天最後一站）、一鍵用 Google Maps 開啟當天路線。每天最下面有「＋ 新增行程」，直接加到那一天，表單裡可以搜尋地點。名稱和地址都可以按「搜尋」用 Google 找，選了就一起填好地址和座標；只打地址沒有搜尋的話，存檔時會自動用地址查座標。選時間可以用時間軸：點一下選時間，拖藍色方塊移動，拖兩邊的圓點改開始和結束（一格 15 分鐘），灰色是當天其他行程；也可以直接輸入時間。「＋ 交通」一次加入起點和終點兩站（可以跨天，例如紅眼班機）；「＋ 住宿」選入住和退房日期，每一晚都會出現在那天的最後一站，退房那天是第一站。交通和住宿都是連動的一組（地點前面有 🔗）：刪除一站會整組刪除，點開任一站、按「編輯」，就可以「編輯整組」。旅行中打開時，今天（標「今天」）和之後的日子排在最前面，已經過去的日子移到最下面，而且預設收起來（點「▶ 已經過去的日子」就能打開）；旅行結束後，每一天都收在這裡 |
| 地圖 | 每天用不同顏色顯示地點，所有行程依順序連線並用箭頭標出方向：同一天是實線，前一天最後一站到隔天第一站是虛線。灰色是還沒安排的地點。旅行當天打開時，地圖會自動對準今天的地點 |
| 費用 | 記錄誰付款、誰分攤、付款人已經收回多少，算出每人已付和應付的金額，並建議怎麼還錢最省事。費用列表照日期一天一組，標題有當天小計（住宿整筆算在入住那天） |
| 行程的費用 | 新增地點、住宿、交通時可以順便填費用，會自動加到「費用」並連在一起（卡片顯示 💰，費用顯示 📍）。刪除行程時，連在一起的費用也會一起刪除 |
| 日曆 | 按頁首的「📅 日曆」（手機上只有 📅 圖示），行程會同步到一個專屬的 Google 日曆（例如「旅行：加州公路旅行」，建在網站擁有者的帳號下）。旅伴在同一個畫面輸入自己的 Gmail，就能把日曆加到自己的 Google 日曆（只能看）。之後在網頁上改了行程，幾秒內會自動同步。直接在試算表裡改的話，下次有人打開網頁（或網頁正開著）時會自動同步。有時間的行程是 1 小時的活動，沒有時間的是全天活動，交通和住宿整組合成一個活動。所有時間都是當地時間：同步時會依每個地點的位置自動找出當地時區（用 Open-Meteo），跨時區的航班也會正確，看的人在哪裡，Google 日曆就換算成那裡的時間。旅行的「時區」只給沒有位置的地點用。你自己在那個日曆加的活動不會被刪掉 |
| 行李 | 分類清單、負責人、勾選進度，可以一鍵載入常用清單 |
| 中英切換 | 頁首的「EN／中文」按鈕切換語言，會記住上次的選擇。網址後面加 `?lang=en` 會直接打開英文版，方便分享給看不懂中文的朋友。按鈕和表單用內建的對照表；行程內容（地點名稱、備註、地址、費用項目、行李物品）用 Google 翻譯自動翻，試算表裡存的還是中文 |
| 記住上次看的 | 重新打開時，會回到上次看的旅行，並從「行程」分頁開始。記在瀏覽器裡，也記在網址後面（`#trip=…`）。都沒有記錄的話，會打開正在進行的旅行，再來是最快要出發的旅行 |
| 地點資訊頁 | 點一個地點會打開資訊頁，顯示哪一天、時間、分類、地址、費用和完整的備註；要改的話，按最下面的「編輯」。地點旁邊的 📍 按鈕會跳到它在地圖上的位置 |
| 怎麼去 | 資訊頁會用 Google 的路線服務（不需要 API key）自動算出從上一站過來的走路、開車／叫車、大眾運輸時間和要搭哪條線，並標出推薦的方式：走路 25 分鐘以內就走路；大眾運輸方便（最多比開車多 20 分鐘、最多搭兩段、總共走路不超過 20 分鐘）就搭大眾運輸；開車超過 30 分鐘的地方，會多算一種「混合」（叫車到車站再搭車）；都不方便，或是晚上 10 點以後，就推薦叫車。起點可以改成當天的其他站或前一晚的住宿；點一種方式會在 Google Maps 打開詳細路線（大眾運輸會帶上行程的抵達時間；這不是 Google 公開的網址寫法，不支援的裝置可能會變成現在出發），也可以從現在的位置出發。時間沒有算塞車；沒有座標的地點算不出來。也可以按「✏️ 自己填」寫自己的走法（例如搭哪一班巴士、在哪裡買票），會排在最前面，也會寫進 Google 日曆的活動說明 |
| 問路卡 | 每個地點旁邊的 👁 按鈕（地圖上的標記也有「問路」連結）會打開一張大字卡片：用 Google 翻譯把地名和地址翻成西班牙文和英文（地名後面的括號裡已經有英文或西文的話，例如「巴爾博亞公園 (Balboa Park)」，就直接用括號裡的字），可以直接拿給當地人看 |

其他：
- 可以建立多個旅行，每個旅行有自己的日期和成員
- 每 60 秒自動更新一次，從別的分頁或 App 切回來時也會馬上更新，可以看到同行朋友的修改

## 檔案

```
src/Code.gs            後端：讀寫 Google Sheets、搜尋地點
src/Index.html         網頁介面（HTML + CSS + JavaScript 都在這個檔案裡）
src/appsscript.json    Apps Script 的設定（時區、網頁 app 權限）
dev/fake-apps-script.js  本地預覽用：在瀏覽器裡模擬 Google Sheets
dev/build-preview.py     產生本地預覽頁面
```

## 資料表格

資料存在你自己的 Google 試算表裡，有四個分頁。**不用自己建**：第一次打開網頁時，程式會自動建好這四個分頁、標題列和每一欄的格式。

| 分頁 | 欄位 |
|---|---|
| 旅行 | ID、名稱、開始日期、結束日期、成員、貨幣、時區 |
| 地點 | ID、旅行ID、名稱、地址、緯度、經度、分類、日期、順序、時間（開始時間）、備註、交通連結（同一組交通或住宿會有一樣的值）、結束時間、怎麼去（自己填的走法，可以空白） |
| 費用 | ID、旅行ID、日期、項目、分類、金額、付款人、分攤人、已收金額、地點連結 |
| 行李 | ID、旅行ID、分類、物品、負責人、已準備 |

注意：
- **不要改分頁名稱，也不要調換欄位順序**，程式是按照欄位的位置讀資料的
- ID 欄是程式自動產生的，不要手動修改
- 用舊版建好的表格要更新程式的話，先在「地點」分頁最右邊（「結束時間」後面）加一欄「怎麼去」
- 你可以直接在表格裡修改其他內容，網頁重新整理後就會看到

## 安裝（在你自己的 Google 帳號上架一個）

每個人裝的都是自己的一份：資料存在你自己的 Google 試算表，網站跑在你自己的 Apps Script 上，跟別人的完全分開。不用付錢，也不用任何 API key。

有三種方式，選一種就好：

| 方式 | 適合 | 需要 |
|---|---|---|
| **最簡單：從範本建立副本** | 大部分人 | 只要瀏覽器，不用複製程式碼 |
| A. 在網頁上複製貼上 | 想自己看過每個檔案 | 只要瀏覽器 |
| B. 用 clasp 指令 | 會用終端機，之後想方便更新程式 | Node.js、git |

### 最簡單：從範本建立副本

1. 打開 **[建立範本的副本](https://docs.google.com/spreadsheets/d/1EXebn2kEtEhgZFPK8uF8Nr2z7Ea5MFFmhA9AyH-et3k/copy)**，按「建立副本」。你的 Google 雲端硬碟會多一份試算表，程式已經裝在裡面
2. 在你的副本裡，點選單 **擴充功能 → Apps Script**
3. 接著做下面的「[發佈成網頁 app](#發佈成網頁-app)」

範本裡沒有任何旅行資料。複製之後，那份試算表和程式都是你自己的，跟範本和其他人沒有關係。範本的程式是 GitHub 上某個時間點的版本，想用最新版，可以照方式 A 把 `src/` 的檔案重新貼一次。

### 方式 A：在網頁上複製貼上

1. 打開 [Google 試算表](https://sheets.new)，建立一個新的空白試算表，名稱隨意（例如「旅行規劃」）
2. 點選單 **擴充功能 → Apps Script**，會打開一個新分頁
3. 左邊有一個 `程式碼.gs`（或 `Code.gs`）。把裡面的內容全部刪掉，貼上 `src/Code.gs` 的內容
4. 點左邊「檔案」旁邊的 **＋ → HTML**，名稱輸入 `Index`（不用打 `.html`），把內容全部換成 `src/Index.html` 的內容
5. **（必要）** 點左邊的齒輪「專案設定」，勾選 **在編輯器中顯示「appsscript.json」資訊清單檔案**，回到編輯器，把 `appsscript.json` 的內容換成 `src/appsscript.json`。這一步會打開 Google 日曆的進階服務，沒有它，日曆同步會失敗
6. 按 **儲存**（Ctrl+S 或 Cmd+S）
7. 接著做下面的「發佈成網頁 app」

#### 發佈成網頁 app

1. 右上角點 **部署 → 新增部署作業**
2. 點「選取類型」旁邊的齒輪，選 **網頁應用程式**
3. 設定：
   - **執行身分**：我
   - **誰可以存取**：所有人（打開網址不用登入 Google）。想讓朋友先登入 Google 才能用，就選「所有擁有 Google 帳戶的使用者」；只想自己用就選「只有我自己」。用 clasp 的話，把 `src/appsscript.json` 的 `access` 分別改成 `ANYONE` 或 `MYSELF`
4. 按 **部署**
5. 第一次會要求授權：選你的 Google 帳號。如果看到「Google 尚未驗證這個應用程式」，點 **進階 → 前往「…」（不安全）**。這是你自己架的程式，Google 沒有審核過，所以會出現這個提示，這是正常的
6. 部署完成後會給你一個網址（`https://script.google.com/macros/s/.../exec`），打開就是 app。第一次打開會自動建好試算表的四個分頁，然後按「建立第一個旅行」開始用

### 方式 B：用 clasp 指令

[clasp](https://github.com/google/clasp) 是 Google 的指令列工具，可以直接把 `src/` 裡的檔案上傳到 Apps Script。

1. 安裝 Node.js，然後安裝 clasp（不需要 `sudo`）：
   ```bash
   npm install -g --prefix ~/.local @google/clasp
   ```
   （`~/.local/bin` 要在你的 PATH 裡）
2. 打開 https://script.google.com/home/usersettings ，把 **Google Apps Script API** 打開
3. 下載程式碼並登入 Google（會打開瀏覽器讓你授權）：
   ```bash
   git clone https://github.com/willy229liu/TripSchedule.git
   cd TripSchedule
   clasp login
   ```
4. 建立一個新的 Google 試算表和它的 Apps Script 專案（會在資料夾裡產生 `.clasp.json`）：
   ```bash
   clasp create --type sheets --title "旅行規劃" --rootDir src
   ```
5. 上一步可能會用預設的檔案蓋掉 `src/` 裡的檔案，先還原，再上傳：
   ```bash
   git checkout -- src && git clean -f src
   clasp push --force
   ```
6. 發佈成網頁 app，會印出一個部署作業 ID（`AKfy...` 開頭）：
   ```bash
   clasp deploy -d "第一版"
   ```
7. 網址是 `https://script.google.com/macros/s/<部署作業 ID>/exec`。用你的 Google 帳號打開它，第一次會要求授權（看到「Google 尚未驗證這個應用程式」就點 **進階 → 前往「…」（不安全）**）。之後就可以把網址分享給同行的朋友

### 在手機上使用

用手機瀏覽器打開網址，然後：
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
4. 如果是用「方式 B」安裝的，已經有 `.clasp.json` 了，跳過這步。不然在專案資料夾建立 `.clasp.json`（已經在 `.gitignore` 裡，不會被 commit）。`scriptId` 在 Apps Script 編輯器的「專案設定」裡可以找到：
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

**注意**：`src/appsscript.json` 裡的 `webapp.access` 決定誰能打開網站。現在設成 `ANYONE_ANONYMOUS`（所有人，不用登入 Google）。改成 `ANYONE` 的話要先登入 Google 才能打開；改成 `MYSELF` 的話，部署後朋友就打不開了。

### 方法二：手動貼上

1. 把新的內容貼到 Apps Script 編輯器，儲存
2. **部署 → 管理部署作業** → 點鉛筆圖示 → 「版本」選 **新版本** → 部署

這樣網址不會變。如果你選的是「新增部署作業」，會產生一個新的網址。

想先試試看再正式發佈，可以用 **部署 → 測試部署作業**，它會給你一個永遠是最新程式碼的測試網址（只有你自己能打開）。

## 分享給同行的朋友

有兩種方式，差別在於「用誰的權限讀寫表格」：

| 方式 | 設定 | 好處 | 要注意 |
|---|---|---|---|
| A. 用你的權限（預設） | 執行身分：**我**；誰可以存取：**所有人** | 朋友不需要表格的權限，也不用登入 Google，打開網址就能用，最簡單 | 任何拿到網址的人都能看和修改資料（包括備註裡的訂位代號），網址只傳給信任的人。想多一道門檻，可以改成「所有擁有 Google 帳戶的使用者」，打開時要先登入 Google |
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
| Google Apps Script `Maps.newDirectionFinder()` | 資訊頁的「怎麼去」 | 每天有使用次數上限；打開資訊頁才會算，算過的會存在快取 6 小時 |
| OpenStreetMap | 地圖圖磚 | 免費，適合個人和小量使用 |
| Leaflet | 地圖程式庫 | 開源免費 |
| Open-Meteo | 天氣預報 | 免費、不用 key，只有未來 16 天的預報 |
| Google Apps Script `LanguageApp` | 英文版和問路卡（西文、英文）的自動翻譯 | 免費，每天有使用次數上限；翻過的內容會存在快取 6 小時和瀏覽器裡，不會每次重翻 |

## 目前的限制

- 不是真正的即時同步：每 60 秒自動更新一次，或切回網頁、切換旅行時更新
- 直接改試算表後，要有人打開網頁，日曆才會同步
- 手機上不能用手指拖放，要把地點移到另一天，請在編輯地點時改「哪一天」
- 為了打開得快，資料會放在 Apps Script 的快取裡。在 app 裡存檔會馬上更新快取；直接在試算表裡改的話，網頁打開後幾秒內（或每 60 秒的自動更新）才會看到
- 沒有離線模式，需要網路
- 費用只支援一種貨幣（每個旅行設定一種）

## 授權

[MIT License](LICENSE)：可以自由使用、修改和分享，只要保留原本的版權聲明。
