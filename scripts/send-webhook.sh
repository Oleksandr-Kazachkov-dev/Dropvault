#!/usr/bin/env bash
# Sends a signed payment webhook to the store, the same event id every time.
#
#   scripts/send-webhook.sh <orderId> <amountCents> [succeeded|failed] [times=2]
#
# Env: WEBHOOK_URL (default http://localhost:4000/api/webhooks/payment),
#      WEBHOOK_SECRET (default dev-webhook-secret), EVENT_ID (default random).
set -euo pipefail

if [[ $# -lt 2 ]]; then
  sed -n '2,8p' "$0" >&2
  exit 2
fi

order_id=$1
amount=$2
outcome=${3:-succeeded}
times=${4:-2}
url=${WEBHOOK_URL:-http://localhost:4000/api/webhooks/payment}
secret=${WEBHOOK_SECRET:-dev-webhook-secret}
event_id=${EVENT_ID:-evt_manual_$(date +%s)_$RANDOM}

body=$(printf '{"id":"%s","type":"payment.%s","data":{"orderId":"%s","amountCents":%s}}' \
  "$event_id" "$outcome" "$order_id" "$amount")

for ((i = 1; i <= times; i++)); do
  t=$(date +%s)
  v1=$(printf '%s.%s' "$t" "$body" | openssl dgst -sha256 -hmac "$secret" | awk '{print $NF}')
  printf 'delivery %d of %s: ' "$i" "$event_id"
  curl --silent --show-error --write-out ' (HTTP %{http_code})\n' \
    --header 'content-type: application/json' \
    --header "x-mock-signature: t=$t,v1=$v1" \
    --data-binary "$body" "$url"
done
