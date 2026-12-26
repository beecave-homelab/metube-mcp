#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
case ${1:-install} in
 start|stop|restart|status) exec systemctl "$1" metube-mcp.service ;;
 install) ;;
 *) echo 'Usage: sudo ./service.sh install|start|stop|restart|status' >&2; exit 2 ;;
esac
[[ $EUID = 0 && -f /etc/debian_version ]] || exit 1
export PATH=/usr/local/bin:/usr/bin:/bin
./setup.sh
npm prune --omit=dev --ignore-scripts
app=/opt/metube-mcp
install -d "$app"
cp -R dist node_modules package.json "$app/"
if [[ ! -e /etc/metube-mcp.env ]]; then
 (umask 077; set -C; printf 'MCP_TOKEN=%s\n' "$(node -p "require('crypto').randomBytes(32).toString('hex')")" > /etc/metube-mcp.env)
fi
cat >/etc/systemd/system/metube-mcp.service <<UNIT
[Unit]
Description=MeTube MCP
After=network.target
[Service]
DynamicUser=yes
WorkingDirectory=$app
EnvironmentFile=/etc/metube-mcp.env
ExecStart=$(command -v node) $app/dist/server.js --http
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
CapabilityBoundingSet=
MemoryMax=384M
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable metube-mcp.service
systemctl restart metube-mcp.service
curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8787/healthz
