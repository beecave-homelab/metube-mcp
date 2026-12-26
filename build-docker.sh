#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
case ${1:-build} in
 build) docker build -t metube-mcp:local . ;;
 deploy)
 config=${2:-"$HOME/.config/metube-mcp/docker.env"}
 if [[ ! -e $config ]]; then
   mkdir -p "$(dirname "$config")"
   (umask 077; set -C; printf 'MCP_TOKEN=%s\n' "$(openssl rand -hex 32)" > "$config")
 fi
 grep -Eq '^MCP_ACCESS_TEAM=[a-z0-9-]+$' "$config" || grep -Eq '^MCP_TOKEN=[a-zA-Z0-9_-]{32,128}$' "$config" || exit 1
 ./build-docker.sh build
 docker run -d --name metube-mcp --restart unless-stopped --read-only \
   --cap-drop ALL --security-opt no-new-privileges --memory 384m --pids-limit 64 \
   --env-file "$config" -p 127.0.0.1:8787:8787 metube-mcp:local
 for _ in {1..30}; do
   if curl -fsS http://127.0.0.1:8787/healthz >/dev/null 2>&1; then exit 0; fi
   sleep 1
 done
 echo 'Health check failed' >&2; exit 1 ;;
 *) echo 'Usage: ./build-docker.sh build|deploy [env-file]' >&2; exit 2 ;;
esac
