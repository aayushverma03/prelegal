#!/bin/sh
set -e
CONTAINER=prelegal
docker rm -f "$CONTAINER" 2>/dev/null && echo "Stopped ${CONTAINER}" || echo "${CONTAINER} not running"
