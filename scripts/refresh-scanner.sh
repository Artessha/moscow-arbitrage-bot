#!/usr/bin/env sh
set -eu
: "${SCANNER_BASE_URL:?Set SCANNER_BASE_URL, e.g. https://your-domain}"
: "${SCANNER_REFRESH_SECRET:?Set SCANNER_REFRESH_SECRET}"
curl --fail --silent --show-error --max-time 55 \
  -X POST "${SCANNER_BASE_URL%/}/api/scanner/refresh" \
  -H "Authorization: Bearer ${SCANNER_REFRESH_SECRET}" \
  -H "Content-Type: application/json"
printf '\n'
