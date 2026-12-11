# 1. Build Expo web
FROM node:22-alpine AS web
ENV CI=1
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npx expo export --platform web --output-dir dist

# 2. FastAPI serves API, uploads and the exported web app
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ ./backend
COPY --from=web /app/frontend/dist ./frontend/dist

ENV DATA_DIR=/data
ENV FRONTEND_DIST=/app/frontend/dist

WORKDIR /app/backend
EXPOSE 8000
VOLUME ["/data"]

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
