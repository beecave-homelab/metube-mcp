#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
node -e 'const [major,minor]=process.versions.node.split(".").map(Number); if(major<22||major===22&&minor<9) throw Error("Install Node.js 22.9+ with npm")'
npm ci --include=dev --ignore-scripts
npm test
