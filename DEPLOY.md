# 部署（單一服務 + 持久化磁碟）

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

## Render

1. 把專案推到 GitHub。
2. Render → New → Blueprint，選這個 repo。
3. 使用根目錄的 `render.yaml`。
4. 確認有 1GB persistent disk，掛載在 `/data`。
5. 設定環境變數：
   - `SECRET_KEY`：Render 自動產生
   - `GUEST_MODE=false`（公開上線建議關閉免登入）
   - `DATA_DIR=/data`
   - `FRONTEND_DIST=/app/frontend/dist`
6. 部署完成後開 `https://<service>.onrender.com`。

> Render 免費方案會休眠，且不支援 persistent disk；要 24 小時可用請用 starter 以上方案。

## Railway

1. New Project → Deploy from GitHub repo。
2. Railway 會讀取根目錄 `Dockerfile` 與 `railway.json`。
3. 在 Service → Variables 設定：
   - `SECRET_KEY`
   - `GUEST_MODE=false`
   - `DATA_DIR=/data`
   - `FRONTEND_DIST=/app/frontend/dist`
4. 在 Service → Volumes 新增 volume，掛載到 `/data`。
5. 產生公開網域。

## 上線前檢查

- `GUEST_MODE=false`，避免任何人共用 guest 帳號。
- `SECRET_KEY` 不是預設值。
- `/data` 有掛載 persistent disk。
- 備份 `wardrobe.db` 與 `uploads/`。
- 摳圖功能需要 `rembg[cpu]`；目前映像檔未安裝，未安裝時會回傳提示訊息。
