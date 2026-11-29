FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY server/requirements.txt ./server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt
COPY server/app.py ./server/app.py
COPY --from=frontend /app/dist ./dist
USER 65534:65534
EXPOSE 8080
CMD ["sh", "-c", "exec python -m uvicorn server.app:app --host 0.0.0.0 --port \"${PORT:-8080}\""]
