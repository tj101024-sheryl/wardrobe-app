# 部署到 Ubuntu 主機（Oracle Cloud 免費方案）

目標架構：**一台 Ubuntu 主機跑 FastAPI + SQLite，FastAPI 同時提供前端與 API**，
對外由 Caddy 處理 HTTPS。前端與 API 同網域，所以**不需要** `EXPO_PUBLIC_API_URL`。

```
使用者 ──HTTPS──> Caddy（443，自動憑證）──> 127.0.0.1:8000（uvicorn）
                                              ├─ /        前端（frontend/dist）
                                              ├─ /api     FastAPI
                                              └─ /files   圖片
```

> 若改用 Cloudflare Tunnel，可以完全略過 Caddy 與 80/443，但需要自己的網域。

---

## 0. 主機規格與防火牆

| 項目 | 建議 |
|---|---|
| 形狀 | **Ampere A1（ARM）**，記憶體多、跑得動去背；名額不足才退而用 AMD Micro |
| 系統 | Ubuntu 22.04 或 24.04 |
| 磁碟 | 開機磁碟（Boot volume）即可，資料不會因重開機消失 |
| 入站規則 | `22`（僅你的 IP）、`80`、`443`（0.0.0.0/0） |

> 只有 1GB 記憶體（Micro）時：**不要安裝 AI 去背與偵測模型**，並設 `AI_DETECT_MODE=off`。

---

## 1. 安裝系統套件

```bash
sudo apt update && sudo apt upgrade -y

# Python / 建置工具 / 中文字型（分享圖需要）
sudo apt install -y python3 python3-venv python3-pip git curl \
  fonts-noto-cjk fonts-wqy-zenhei

# Node.js 20（Ubuntu 內建的版本太舊，Expo 需要 20+）
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Caddy（自動 HTTPS）
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

---

## 2. 放程式與建立執行帳號

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin ootd || true
sudo mkdir -p /opt/ootd-box
sudo chown -R "$USER":"$USER" /opt/ootd-box

git clone https://github.com/tj101024-sheryl/wardrobe-app.git /opt/ootd-box
cd /opt/ootd-box
```

---

## 3. 後端依賴

```bash
python3 -m venv /opt/ootd-box/venv
/opt/ootd-box/venv/bin/pip install --upgrade pip
/opt/ootd-box/venv/bin/pip install -r backend/requirements.txt
```

選配（依主機記憶體決定）：

```bash
# 去背（約需 1.5GB RAM）：A1 可裝，Micro 不要裝
# /opt/ootd-box/venv/bin/pip install -r backend/requirements-cutout.txt

# AI 生成內容分數（torch，非常吃記憶體與磁碟）
# /opt/ootd-box/venv/bin/pip install -r backend/requirements-ai.txt
```

> 沒安裝去背時，`/api/cutout` 會回「尚未安裝摳圖引擎」，其他功能不受影響。

---

## 4. 建置前端

```bash
bash /opt/ootd-box/deploy/build-web.sh
```

產物會在 `/opt/ootd-box/frontend/dist`，FastAPI 直接提供它。
（等同手動執行：`cd frontend && npx expo export --platform web --output-dir dist`）

---

## 5. 環境變數

```bash
sudo cp /opt/ootd-box/deploy/env.example /etc/ootd-box.env
sudo nano /etc/ootd-box.env
```

| 變數 | 必填 | 說明 |
|---|---|---|
| `SECRET_KEY` | ✅ | `openssl rand -hex 32` 產生；**設定一次後不要換** |
| `DATA_DIR` | ✅ | 例：`/opt/ootd-box/data`（SQLite 與照片都在此） |
| `FRONTEND_DIST` | ✅ | `/opt/ootd-box/frontend/dist` |
| `AI_DETECT_MODE` | 建議 | 1GB 主機設 `off`；A1 可用 `metadata` |
| `DEMO_MODE` | 選用 | 正式站保持 `false` |
| `CORS_ORIGINS` | 選用 | 前後端同網域時不需要 |

```bash
sudo chmod 600 /etc/ootd-box.env
sudo mkdir -p /opt/ootd-box/data
sudo chown -R ootd:ootd /opt/ootd-box/data /etc/ootd-box.env
```

---

## 6. systemd 開機自動啟動

```bash
sudo cp /opt/ootd-box/deploy/ootd-box.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ootd-box
sudo systemctl status ootd-box --no-pager
```

檢查：

```bash
curl -s http://127.0.0.1:8000/api/health
# {"ok":true,"service":"wardrobe-api"}

journalctl -u ootd-box -n 30 --no-pager
# 應該看到 [startup] DB=... size=... users=... items=...
```

---

## 7. DuckDNS + Caddy

1. 到 <https://www.duckdns.org> 用 Google/GitHub 登入，建立例如 `ootdbox`，
   把 IP 填成主機的公開 IP（之後可用 cron 自動更新）。
2. 確認 DNS 生效：`dig +short ootdbox.duckdns.org`
3. 設定 Caddy：

```bash
sudo cp /opt/ootd-box/deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile      # 把 ootdbox.duckdns.org 改成你的
sudo systemctl reload caddy
```

4. 開 <https://ootdbox.duckdns.org>，應該看到登入頁，憑證由 Caddy 自動申請。

> DuckDNS IP 自動更新（可選）：
> ```bash
> (crontab -l ; echo "*/5 * * * * curl -s 'https://www.duckdns.org/update?domains=ootdbox&token=你的TOKEN&ip=' >/dev/null") | crontab -
> ```

---

## 8. 更新程式

```bash
cd /opt/ootd-box
sudo -u ootd git pull
/opt/ootd-box/venv/bin/pip install -r backend/requirements.txt
bash deploy/build-web.sh
sudo systemctl restart ootd-box
```

資料庫結構變更由 `init_db()` 在啟動時自動補欄位；**更新前先備份**（見下一節）。

---

## 9. 備份

**每日自動備份資料庫**（保留 14 天）：

```bash
sudo -u ootd crontab -e
```

```cron
10 4 * * * cp /opt/ootd-box/data/wardrobe.db /opt/ootd-box/data/wardrobe.backup-$(date +\%Y\%m\%d).db && find /opt/ootd-box/data -name 'wardrobe.backup-*.db' -mtime +14 -delete
```

**匯出完整備份（含照片）**：登入網站 → 設定 → 資料 → 匯出備份，把 zip 下載保存。
還原時用「匯入」，**不要**直接把 db 檔複製覆蓋（會把帳號密碼一起倒回舊版）。

---

## 10. 疑難排解

| 症狀 | 檢查 |
|---|---|
| 網址打不開 | `systemctl status ootd-box`、`systemctl status caddy`、Oracle 安全性清單是否開 80/443 |
| Caddy 拿不到憑證 | DNS 是否指到正確 IP、80 埠是否對外開放 |
| 分享圖中文變方塊 | 是否安裝 `fonts-noto-cjk`，裝完 `systemctl restart ootd-box` |
| 去背回 501 | 沒安裝 `requirements-cutout.txt`（正常降級） |
| 記憶體不足被 OOM | 1GB 主機請設 `AI_DETECT_MODE=off`，不要裝 rembg/torch |
| 登入一直 401 | 確認 `SECRET_KEY` 沒有被改動；改了就會全部登出 |

---

## 11. 上線檢查清單

- [ ] `SECRET_KEY` 是隨機產生、且已寫進 `/etc/ootd-box.env`（權限 600）
- [ ] `DATA_DIR` 在開機磁碟上，重開機後資料還在
- [ ] uvicorn 只綁 `127.0.0.1`（不对外開 8000）
- [ ] 只有 22（限制來源 IP）、80、443 對外
- [ ] 已匯出一次備份 zip
- [ ] `DEMO_MODE=false`、`GUEST_MODE` 已移除
