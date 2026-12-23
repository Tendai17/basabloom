#!/usr/bin/env bash
set -eu
export HOST=0.0.0.0 PORT=3000
if [ -n "${CODESPACE_NAME:-}" ] && [ -n "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]; then
  export ORIGIN="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
fi
if ! curl -fsS http://127.0.0.1:3000/healthz >/dev/null 2>&1; then
  nohup npm start > /tmp/basabloom-server.log 2>&1 </dev/null &
  for attempt in {1..30}; do
    if curl -fsS http://127.0.0.1:3000/healthz 2>/dev/null; then exit 0; fi
    sleep 1
  done
  echo "Startup failed. Check /tmp/basabloom-server.log" >&2
  exit 1
fi
