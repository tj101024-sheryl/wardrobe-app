# 部署（單一服務 + 持久化磁碟）

> **Oracle Cloud / 一般 Ubuntu 主機**：請看 [`DEPLOY_UBUNTU.md`](DEPLOY_UBUNTU.md)
> （systemd + Caddy + DuckDNS，不需要 Docker）。

這個專案用一個 Docker 容器同時提供：

- Expo web 靜態網站
- FastAPI `/api`
- 上傳照片 `/files`

SQLite、照片、摳圖與分享圖都放在 `/data`，部署平台必須掛載 persistent disk。

## 本機 production 測試

```bash
cd frontend
npx expo export --platform web --output-dir dist
cd ../backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

開 `http://localhost:8000` 就會同時看到網站與 API。

## Render（電腦關機也能用的完整版）

專案已附 `Dockerfile` 與 `render.yaml`（單一容器同時提供前端、`/api`、`/files`）。

### 一鍵建立
1. 用 GitHub 帳號登入 [Render](https://dashboard.render.com/)。
2. 打開 Blueprint 建立頁，連 GitHub 並選 `wardrobe-app`：
   <https://render.com/deploy?repo=https://github.com/tj101024-sheryl/wardrobe-app>
   （或 Render → New → Blueprint → 選 `wardrobe-app`）
3. Render 會讀取 `render.yaml`，方案是 **Starter（付費）**，會建立 1GB persistent disk 掛在 `/data`，`SECRET_KEY` 自動產生。
4. 按 **Apply / Deploy**，第一次建置約 5～10 分鐘。
5. 完成後網址固定為 `https://ootd-box.onrender.com`（若名稱被用過會加後綴），電腦關機也能開。

費用：Starter 約 **US$7/月**＋1GB disk 約 US$0.25/月。  
Render 免費方案 **沒有 persistent disk**，休眠喚醒或重新部署後資料庫與照片會被清空，所以完整版不建議用 free。

### 部署後要注意
- 雲端是新的空資料庫，**不會自動帶入本機 `backend/data`**。要保留本機資料，請在本機完整版「設定 → 資料」匯出 zip，再到 Render 網站註冊新帳號後匯入。
- 雲端版不包含 AI 去背（`rembg`）與 AI 分數模型，上傳只做 AI 生成簽章檢查；其他登入、訪客、上傳、穿搭、月曆、分享圖（已安裝中文字型）皆正常。
- 想改免費方案測試：把 `render.yaml` 的 `plan` 改成 `free` 並刪掉 `disk` 區塊即可，但資料不持久。
- 原本的 Cloudflare Pages 靜態 DEMO（`https://ootd-box-demo.pages.dev`）與 Cloudflare Tunnel 本機完整版都不受影響。

### 手動在 Render 建立（不用 Blueprint）
- New → Web Service → 連 GitHub repo，Runtime 選 **Docker**。
- Health Check Path：`/api/health`。
- Environment：`SECRET_KEY`（隨機 32 字以上）、`DATA_DIR=/data`、`FRONTEND_DIST=/app/frontend/dist`、`AI_DETECT_MODE=metadata`。
- Disks：新增 1GB disk，Mount Path `/data`。

## Railway

1. New Project → Deploy from GitHub repo。
2. Railway 會讀取根目錄 `Dockerfile` 與 `railway.json`。
3. 在 Service → Variables 設定：
   - `SECRET_KEY`
   - `DATA_DIR=/data`
   - `FRONTEND_DIST=/app/frontend/dist`
4. 在 Service → Volumes 新增 volume，掛載到 `/data`。
5. 產生公開網域。

## 免費公開網址（Cloudflare Tunnel）

不付費、不用註冊，把這台電腦變成公開 https 網址。適合期末展示。

```bat
tunnel.bat
```

`tunnel.ps1` 會依序：

1. 找不到 `cloudflared` 就自動下載到 `%USERPROFILE%\cloudflared\`。
2. 沒有 `frontend/dist` 就先做 production build。
3. 後端沒跑就啟動 `uvicorn`（port 8000）。
4. 建立通道並印出 `https://xxx.trycloudflare.com`。

特性與限制：

- 網站、API、照片、AI 去背全部照常運作（都跑在這台電腦）。
- **電腦要開著**，關機、休眠、斷網就失效。
- **每次重開網址都會變**。
- quick tunnel 有速率限制：短時間內重複啟動會出現
  `429 Tunnelstore request failed`，等 10～30 分鐘再試即可。
- 網址公開，知道連結的人會看到**登入頁**；資料只有登入該帳號的人看得到。
  展示完建議關掉視窗。

想要**固定網址**又不想付費，可改用（都需要免費註冊帳號）：

- ngrok：免費方案含 1 個固定 `xxx.ngrok-free.app` 網址
- Tailscale Funnel：免費，會給固定 `https://<machine>.tailnet.ts.net`

## AI 生成內容把關

上傳圖片（衣櫃、穿搭照、大頭貼、靈感庫封面）與影片時，後端會檢查是否為 AI 生成：

- **會擋**：檔案本身帶有生成工具簽章（Midjourney、DALL·E、Stable Diffusion、
  Automatic1111、ComfyUI、InvokeAI、NovelAI、Adobe Firefly、FLUX、
  Bing Image Creator、C2PA 的 `trainedAlgorithmicMedia` 等），回傳 `422`。
- **只提示**：模型算出的 AI 可能性分數放在回應的 `ai_check.score`，
  預設不拿來擋人——實測免費模型會把真實照片判成 0.95 以上。

設定（環境變數）：

| 變數 | 預設 | 說明 |
|---|---|---|
| `AI_DETECT_MODE` | `metadata` | `metadata` 只擋標記、`model` 連分數也擋、`warn` 只記錄、`off` 關閉 |
| `AI_DETECT_THRESHOLD` | `0.65` | 只有 `model` 模式會用到 |
| `AI_DETECT_MODEL` | `Organika/sdxl-detector` | HuggingFace 模型 |
| `AI_DETECT_VIDEO_FRAMES` | `6` | 影片抽幀數 |

選配依賴（沒裝也能運作，只是沒有分數）：

```bash
cd backend
pip install -r requirements-ai.txt   # torch、transformers、imageio-ffmpeg（約 700MB）
```

> Docker 映像**沒有**包含這些依賴，雲端版只做簽章檢查；
> 要連分數一起算，需自行在 Dockerfile 加上 `requirements-ai.txt`。

## 上線前檢查

- 沒有共用帳號：未登入一律 401，訪客是每個瀏覽器各自一組帳號
- `SECRET_KEY` 不是預設值
- `/data` 有掛載 persistent disk。
- 備份 `wardrobe.db` 與 `uploads/`。
- 摳圖功能需要 `rembg[cpu]`；目前映像檔未安裝，未安裝時會回傳提示訊息。
