#!/bin/sh
set -e

IMAGE=prelegal:dev
CONTAINER=prelegal
PORT=${PORT:-3000}

cd "$(dirname "$0")/.."

docker build -t "$IMAGE" .
docker rm -f "$CONTAINER" 2>/dev/null || true
docker run -d --name "$CONTAINER" -p "${PORT}:3000" \
    -v "$(pwd)/backend/data:/app/backend/data" \
    "$IMAGE"

echo "Prelegal running at http://localhost:${PORT}"
