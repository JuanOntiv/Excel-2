# Builder
FROM python:3.11-slim AS builder

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN apt-get update && \
    apt-get install -y --no-install-recommends gcc build-essential && \
    rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt .


RUN python -m venv /opt/venv && \
    /opt/venv/bin/pip install --upgrade pip && \
    /opt/venv/bin/pip install --no-cache-dir -r requirements.txt

# RUN python -m venv /opt/venv \
# 	pip install --upgrade pip && \
#     pip install --no-cache-dir -r requirements.txt

# Final
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
	PATH="/opt/venv/bin:$PATH"

WORKDIR /app/backend

COPY --from=builder /opt/venv /opt/venv

COPY backend/ .

EXPOSE 8000

# start.sh migra con Alembic, asi que create_all() sobra.
ENV RUN_CREATE_ALL_ON_STARTUP=false

CMD ["sh", "start.sh"]
