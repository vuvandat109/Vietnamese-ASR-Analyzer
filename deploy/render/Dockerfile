FROM node:22-bookworm-slim AS frontend
WORKDIR /frontend
COPY web/frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/frontend/ ./
RUN npm run build

FROM python:3.11-slim-bookworm AS weights
WORKDIR /model
COPY models/vimd_epoch_3/weights.* ./
RUN cat weights.0 weights.1 > speech.onnx

FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MALLOC_ARENA_MAX=2 PORT=10000
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libsndfile1 libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home --uid 10001 asr
COPY web/backend web/backend
COPY dataset/vietnamese_dictionary_clean.json dataset/
COPY models/vimd_epoch_3/vocab.json models/vimd_epoch_3/vimd_trigram.json.gz models/vimd_epoch_3/
COPY --from=weights /model/speech.onnx models/vimd_epoch_3/
COPY --from=frontend /frontend/dist web/frontend/dist
WORKDIR /app/web/backend
ENV MALLOC_TRIM_THRESHOLD_=131072 MALLOC_MMAP_THRESHOLD_=524288
USER asr
EXPOSE 10000
CMD ["sh","-c","exec python -m uvicorn main:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1 --no-access-log"]
