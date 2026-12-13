# 純靜態示範版（Cloudflare Pages）

**不需要後端、不需要資料庫、不需要 Oracle。**
前端直接使用瀏覽器本地的資料（localStorage），第一次開啟時載入內建示範資料。

```
使用者 ──> https://xxx.pages.dev（純靜態檔）
                 └─ 資料存在「各自的瀏覽器」，彼此看不到
```

---

## 1. 建置

```bash
bash deploy/build-static.sh
# 產物：frontend/dist-static
```

等同手動執行：

```bash
cd frontend
EXPO_PUBLIC_STATIC_DEMO=true npx expo export --platform web --output-dir dist-static
```

> 關鍵是 `EXPO_PUBLIC_STATIC_DEMO=true`：開啟後前端完全不呼叫 `/api`，
> 改用 `src/staticDemo.ts` 的本地資料層。

---

## 2. 部署到 Cloudflare Pages

### 方式 A：連 GitHub（推薦，推一次就自動更新）

1. 把專案 push 到 GitHub（金鑰與資料庫已在 `.gitignore` 內）
2. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
3. 選這個 repo，設定：

| 設定 | 值 |
|---|---|
| Framework preset | None |
| Root directory | `frontend` |
| Build command | `npm ci && npx expo export --platform web --output-dir dist-static` |
| Build output directory | `dist-static` |
| Environment variable | `EXPO_PUBLIC_STATIC_DEMO=true` |

4. Save and Deploy → 拿到 `https://<專案名>.pages.dev`

### 方式 B：直接上傳資料夾

```bash
cd frontend
npx wrangler pages deploy dist-static --project-name ootd-box-demo
```

（第一次會要求登入 Cloudflare）

---

## 3. 示範資料

- 來源：`frontend/src/demo/snapshot.json`（從真實後端匯出的一份快照）
- 圖片：`frontend/public/demo/*.png`（純色佔位卡）
- 內容：15 件單品、12 天穿搭、2 篇貼文、1 套妝容配方、3 筆靈感庫、洞察統計

要換成自己的照片：

1. 用同檔名覆蓋 `frontend/public/demo/` 裡的圖，或
2. 重新從後端匯出快照（`snapshot.json` 內的 `/demo/xxx.png` 路徑要對得上檔名）

> ⚠️ 靜態版的圖片是公開的，任何人拿到網址都能下載。
> 不要放臉部特寫、住家、車牌、姓名地址等私人資訊。

---

## 4. 哪些功能不支援（會隱藏或顯示提示）

| 功能 | 靜態版 |
|---|---|
| 瀏覽衣櫥、紀錄、動態、洞察、靈感庫 | ✅ 正常 |
| 新增／編輯／刪除單品與穿搭 | ✅ 只改本機資料 |
| AI 去背 | ❌ 顯示「示範版不支援」 |
| 匯出／匯入備份 | ❌ 已隱藏 |
| 分享連結、抓商品連結 | ❌ 不支援 |
| 多人共用同一份資料 | ❌ 每人各自一份 |

「設定 → 資料與儲存」有 **重設示範資料** 按鈕，可以還原成預設內容。

---

## 5. 測試方式

1. 本機：`bash deploy/build-static.sh`，用任何靜態伺服器打開（需要 SPA fallback）
2. 線上：手機開**無痕視窗** → 應該直接看到示範衣櫥，**不是登入頁**
3. 新增一件單品 → 重新整理 → 還在（存在 localStorage）
4. 換另一個無痕視窗 → 看到的是原始示範資料（各自獨立）
5. 按「重設示範資料」→ 回到預設內容

---

## 6. 什麼時候不該用靜態版

如果老師要求「要有資料庫／要能真的登入／多人共用」，靜態版就不算數，
那時要回到 `DEPLOY_UBUNTU.md`（Oracle 或任何 Ubuntu 主機 + Caddy）。
