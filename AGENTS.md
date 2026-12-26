# MeTube MCP

- Use strict TypeScript and the MCP SDK. Keep stdio stdout reserved for MCP. Build with npm run build. Never edit generated dist files.
- Run ./setup.sh and shellcheck *.sh before committing. npm run check reads live MeTube history. Use synthetic data for tests and never submit or remove live media without explicit authorization.
- Preserve read-only defaults, strict input schemas, bounded responses and exact host checks. Keep inbound credentials separate from outgoing Cloudflare service credentials. Never commit secrets, history or environment files.
- Verify HTTP auth failures and successful MCP discovery. Keep the public edge behind Access and keep the origin private. Never change live portal policies without approval.
- For local automated visual tests use dedicated Playwright Chromium only. Never launch personal Chrome or Edge as fallback.
