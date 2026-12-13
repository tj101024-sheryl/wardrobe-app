# 穿搭衣櫃（Wardrobe）

個人穿搭與衣櫃管理網站。可貼商品網址抓圖、上傳截圖、一鍵摳圖，並規劃穿搭編輯器與社群分享。

## 報告 Demo 版

```bat
demo.bat          :: 電腦版，http://localhost:8001
demo-mobile.bat   :: 手機版，同一個 Wi-Fi，掃 QR 或輸入區網網址
demo-stop.bat     :: 停止 Demo
```

使用獨立的 `backend/demo_data/` 與自動登入的 `demo` 帳號，不會動到正式資料。Demo 在背景執行，關掉命令視窗不會停。第一次啟動會自動建置 `frontend/dist-demo` 並灌入範例資料；要重置請執行 `demo.bat -Reset`。

## 技術棧

| 層 | 技術 |
|---|---|
| 前端 | Expo (React Native) + TypeScript + Expo Router（Web / 日後 iOS・Android） |
| 後端 | Python FastAPI + SQLite + JWT |
| 抓圖 | httpx + BeautifulSoup（OG / JSON-LD / img / 內嵌 JSON） |
| 摳圖 | rembg（本地、免費） |

## 啟動方式

### 最快方式：雙擊 `start.bat`

`start.bat` 會自動：

1. 偵測目前正在上網的網路卡 IP（避免同時有 Wi-Fi／校園網路／熱點時抓錯）。
2. 如果偵測到手機連著電腦熱點，會自動改用 `192.168.137.1`。
3. 用同一個 IP 啟動後端與 Expo：
   - 後端：`http://<IP>:8000`
   - Expo：`http://<IP>:8081`
   - Expo Go：`exp://<IP>:8081`
4. 關掉這個專案上次留下的舊 Metro／後端，避免 QR 還指向上一個網路的 IP。
5. **預設在背景執行**，所以啟動後可以直接關掉命令列視窗，伺服器不會停。

手機和電腦要在同一個網路（同一個 Wi-Fi，或手機連電腦熱點）。常用參數：

```bat
start.bat                  :: 背景啟動，可關閉命令列
start.bat -Visible         :: 開啟視窗與 QR（視窗要保留）
start.bat -Hotspot         :: 強制使用電腦熱點 IP
start.bat -Ip 192.168.1.111 :: 手動指定電腦 IP
start.bat -DetectOnly      :: 只顯示目前偵測到的 IP，不啟動
start.bat -Clear           :: 清除 Metro 快取後啟動
stop.bat                   :: 停止背景的 Metro／後端
```

> 背景模式沒有 QR，請在 Expo Go 選「輸入 URL」貼上 `exp://<IP>:8081`。
> 如果手機連不上，先以管理員執行一次 `fix-firewall.bat`，放行 8081／8000。
> 校園或公共 Wi-Fi 有時會隔離裝置，這時改用電腦的「行動熱點」再跑 `start.bat -Hotspot` 最穩。
> Expo Go 必須支援目前的 SDK 58；若顯示版本不相容，請先更新商店中的 Expo Go。

### 手動啟動

#### 1. 後端（port 8000）

```bash
cd backend
pip install -r requirements.txt
pip install "rembg[cpu]" email-validator
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

#### 2. 前端（port 8081）

```bash
cd frontend
npm install
npx expo start --host lan --port 8081
```

開啟 http://localhost:8081。手機版 Expo Go 掃描終端機的 QR，或手動輸入
`exp://<電腦區網IP>:8081`。

> 前端預設會跟隨 Expo 的區網位址找後端；`start.bat` 另外會設定
> `EXPO_PUBLIC_API_URL=http://<IP>:8000`，所以多網卡時也不會打到舊 IP。

> **登入方式**：預設要登入才能使用。登入頁有「先以訪客身分開始」，
> 會為**每個瀏覽器**建立一組獨立帳號（`POST /api/auth/anonymous`），
> 資料互不相通；之後可到「設定 → 帳號與安全 → 註冊保留資料」升級成正式帳號。

## 功能

- 衣櫃：上傳截圖或相簿選圖、分類、季節/場合/天氣/風格標籤、品牌紀錄、品牌統計與篩選、搜尋篩選
- 新增項目：左側圖片預覽＋相簿／拍照／貼商品連結；品牌快速 chips；更多資訊可收合
- 貼連結抓圖：GRL、GU、UNIQLO、NET、ZOZOTOWN、蝦皮、淘寶等，可選多張、直接貼圖片網址、填名稱／品牌／顏色／分類
- 摳圖：一鍵移除背景，透明 PNG，原圖/摳圖切換檢視
- 穿搭：每日 Look、穿搭照／妝容照、快速列表與畫布拼貼（拖曳、縮放、旋轉、圖層）
- 尺寸指南：依身高、尺寸系統與版型估算衣長／褲長／裙長；可自訂自己的習慣尺寸
- 我的身形：身高、體重、尺寸系統、版型偏好與各分類尺寸偏好，只用於個人化推薦
- 日曆與未來穿搭：排程、到當天提醒、確認後才累計穿著次數
- 天氣穿搭：Open-Meteo／手動天氣、推薦清單、所有場合自動配整套
- 顏色牆：12 色＋HSV 色彩圓盤、衣服／穿搭分頁、單色或整套篩選
- 卡片堆疊：點擊左／右收藏或跳過、撤銷、洗牌、收藏帶入今日穿搭
- 社群：動態牆（探索／追蹤）、雙欄瀑布流、領域／格式／篩選／搜尋／排序、儲存篩選、男生／女生／中性內容取向、穿搭／妝容／保養／教學／產品推薦標籤、按讚、留言、追蹤、個人頁
- 分享：IG 限動／貼文、FB 貼文分享圖與系統分享面板
- AI 內容把關：上傳圖片／影片若帶有 AI 生成標記（Midjourney、DALL·E、Stable Diffusion、ComfyUI 等）會被擋下，並回傳 AI 可能性分數
- 離線快取：動態牆與穿搭首頁斷線時顯示上次資料

### 後續可擴充

- IG 限動原生深度連結（需開發版）
- 完整論壇／通知推播
- 更智慧的個人化穿搭推薦

## 部署

一般 Ubuntu 主機（Oracle Cloud 免費方案、DuckDNS + Caddy）請看
[`DEPLOY_UBUNTU.md`](DEPLOY_UBUNTU.md)。

只有靜態示範版（Cloudflare Pages，不需要後端）請看
[`DEPLOY_PAGES.md`](DEPLOY_PAGES.md)。

Docker 單一容器（Render／Railway）請看 `DEPLOY.md`。同一個容器同時提供 Expo web、`/api` 與 `/files`，
SQLite 與照片放在持久化磁碟（`/data`）。

本機 production 預覽：

```bash
cd frontend && npx expo export --platform web --output-dir dist
cd ../backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

開 `http://localhost:8000` 就是 production build（前端與 API 同網域）。

## 資料位置

- 資料庫：`backend/data/wardrobe.db`
- 原圖：`backend/data/uploads/`
- 摳圖：`backend/data/cutouts/`

## 抓圖限制說明

僅解析「使用者主動貼上的單一網址」並下載到個人衣櫃，不做批量爬取。部分網站（蝦皮等）有反爬或純動態載入會抓不到，此時請改用截圖上傳。

## 期末報告

- 需求與架構：`計畫書.md`
