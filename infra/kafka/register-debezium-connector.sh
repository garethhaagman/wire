#!/usr/bin/env bash
# Registers (or re-registers) the Debezium outbox connector against the local
# Kafka Connect instance. PUT to /config rather than POST to /connectors so
# re-running this is idempotent — it updates the existing connector in place
# instead of erroring that it already exists.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONNECTOR_JSON="$SCRIPT_DIR/debezium-outbox-connector.json"
CONNECT_URL="${CONNECT_URL:-http://localhost:8083}"

CONFIG_BODY="$(bun -e '
  const full = await Bun.file(process.argv[1]).json();
  console.log(JSON.stringify(full.config));
' "$CONNECTOR_JSON")"

curl -sf -X PUT "$CONNECT_URL/connectors/wire-outbox-connector/config" \
  -H "Content-Type: application/json" \
  -d "$CONFIG_BODY"

echo ""
echo "Registered wire-outbox-connector. Check status with:"
echo "  curl -s $CONNECT_URL/connectors/wire-outbox-connector/status | jq"
