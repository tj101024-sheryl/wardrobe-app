# 1. Build Expo web（完整版，不含示範模式的 localStorage 資料層）
FROM node:22-alpine AS web
ENV CI=1
ENV EXPO_NO_TELEMETRY=1
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npx expo export --platform web --output-dir dist

# 2. FastAPI serves API, uploads and the exported web app
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV EXPO_NO_TELEMETRY=1

# 中文字型供分享圖使用（fonts-wqy-zenhei 有列入 share_image.py 的候選路徑）
RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-wqy-zenhei \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ ./backend
COPY --from=web /app/frontend/dist ./frontend/dist

ENV DATA_DIR=/data
ENV FRONTEND_DIST=/app/frontend/dist
# 雲端映像不安裝 torch/transformers/rembg：只做檔案簽章檢查，不跑模型
ENV AI_DETECT_MODE=metadata

WORKDIR /app/backend
EXPOSE 8000
VOLUME ["/data"]

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
