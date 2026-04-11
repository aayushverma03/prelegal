#!/bin/sh
set -e

IMAGE=prelegal:dev
CONTAINER=prelegal
PORT=${PORT:-3000}

cd "$(dirname "$0")/.."

docker build -t "$IMAGE" .
docker rm -f "$CONTAINER" 2>/dev/null || true

ENV_ARGS=""
if [ -f .env ]; then
    ENV_ARGS="--env-file .env"
fi

docker run -d --name "$CONTAINER" -p "${PORT}:3000" \
    $ENV_ARGS \
    -v "$(pwd)/backend/data:/app/backend/data" \
    "$IMAGE"

echo "Prelegal running at http://localhost:${PORT}"
