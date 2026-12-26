# MeTube MCP

Connect an MCP client to [MeTube](https://github.com/alexta69/metube) to inspect active downloads, review completed jobs and optionally queue new media. The server uses MeTube’s REST API and starts in read-only mode.

## Quick start

You need a running MeTube instance, Node.js 22.9 or later and npm. From the repository root, install dependencies and compile the server.

```sh
npm ci
```

The default MeTube address is `http://127.0.0.1:8081`. If your instance runs elsewhere, set `METUBE_URL` to its HTTPS base URL. A path prefix is supported. **Upgrading from a fixed endpoint?** Set this variable before restarting your client.

For a local connection test, run the following command with your own address.

```sh
METUBE_URL=https://metube.example.org npm run check
```

The check lists available read-only tools and requests one queue entry without printing media details.

### Connect a desktop client

For clients that support stdio, add this entry to the MCP configuration. Replace the server path and MeTube URL, then restart the client. If the client cannot find `node`, use the absolute path to the Node.js executable.

```json
{
  "mcpServers": {
    "metube": {
      "command": "node",
      "args": ["/absolute/path/to/metube-mcp/dist/server.js"],
      "env": {
        "METUBE_URL": "https://metube.example.org"
      }
    }
  }
}
```

Try asking “Which downloads are still pending?” or “Show me the last five entries in the completed list.”

## Tools

| Tool | What it does | Availability |
| -- | -- | -- |
| `metube_history` | Lists `queue`, `pending` or `done` entries in MeTube order | Default |
| `metube_version` | Reports the MeTube and available yt-dlp versions | Default |
| `metube_formats` | Lists formats on servers that support `/formats` | `METUBE_ENABLE_FORMATS=true` |
| `metube_add` | Submits a media URL to MeTube | `METUBE_ALLOW_ADD=true` |

History defaults to the queue with an offset of 0 and a limit of 25. Request up to 100 entries per page. MeTube returns the full history before pagination, so reducing the limit cannot bypass the 8 MiB history response cap.

### Queue a download

Enable submissions only for trusted users. Keep client approval enabled for each write. For example, pass these arguments to `metube_add` to request a pending download.

```json
{
  "url": "https://www.youtube.com/watch?v=VIDEO_ID",
  "format": "mp4",
  "quality": "best",
  "auto_start": false
}
```

Automatic starts require both `METUBE_ALLOW_START=true` and `auto_start: true`. Check the queue before retrying a timeout. MeTube may also return success for a duplicate.

Use `METUBE_ALLOWED_HOSTS` to replace the [default host list](.env.example) with comma-separated exact hostnames. Submissions require HTTPS. The server rejects common playlist URLs and requests a single item, but older MeTube versions may ignore that limit. MeTube and yt-dlp handle subsequent redirects and network requests. Restrict their outbound access to protect private services.

## Configuration

Set environment variables in the process that launches the server. The `npm start` and `npm run check` commands also read `~/.config/metube-mcp/.env` when present. For direct Node.js launches, use `--env-file=/absolute/path/to/private.env` before the script path or use the client's environment settings.

If MeTube is behind Cloudflare Access, supply both `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` from a dedicated service token authorized for MeTube. Keep credentials outside the repository. The server requires HTTPS for these credentials and refuses redirects. Tool arguments cannot change the MeTube endpoint.

## Run as an HTTP service

Start the compiled server with `node dist/server.js --http`. Connect a Streamable HTTP client to `http://127.0.0.1:8787/mcp`. The endpoint accepts JSON POST requests from server-side clients. Browser Origin headers and batches are rejected. `GET /healthz` checks process health independently of MeTube connectivity.

Unauthenticated HTTP is limited to loopback and read-only tools. For HTTP writes or a non-loopback listener, configure one authentication mode.

- **Bearer token** — Set `MCP_TOKEN` to a random secret such as the output of `openssl rand -hex 32`. Configure the client to send it as a bearer token. Keep plain HTTP traffic local.
- **Cloudflare Access** — Follow the portal instructions below. Leave `MCP_TOKEN` unset.

### Docker

Use Docker, Bash, curl and OpenSSL. Run `./build-docker.sh build` to build the image only. For deployment, create a private environment file with an HTTPS address reachable from the container. Container loopback refers to the container itself.

```sh
mkdir -p "$HOME/.config/metube-mcp"
config="$HOME/.config/metube-mcp/docker.env"
(umask 077; set -C; printf 'METUBE_URL=https://metube.example.org\nMCP_TOKEN=%s\n' "$(openssl rand -hex 32)" > "$config")
```

Edit the file to use your own address, then run `./build-docker.sh deploy`. The script publishes port 8787 on host loopback. Recreate the container to apply environment changes.

### Debian or Ubuntu with systemd

Install Node.js and npm on the system PATH, along with curl and CA certificates. Run `sudo ./service.sh install` from a trusted checkout. This builds and tests the project, installs it under `/opt/metube-mcp` and starts a systemd service. The first install generates a bearer token in `/etc/metube-mcp.env`.

Set `METUBE_URL` and any other settings with `sudoedit /etc/metube-mcp.env`. Run `sudo ./service.sh restart` and `sudo ./service.sh status`. Docker and systemd use the same port, so choose one per host.

### Cloudflare Zero Trust and MCP Portal

1. Protect a dedicated MCP hostname with a self-hosted Access application. Enable managed OAuth for non-browser clients and restrict access to authorized users.
2. Remove `MCP_TOKEN` from the service environment. Set `MCP_ACCESS_TEAM` to the team slug and `MCP_ACCESS_AUD` to the MCP application's audience tag. Restart the service or recreate the container.
3. Route a same-host Cloudflare Tunnel to `http://127.0.0.1:8787`. Set the HTTP Host Header to `127.0.0.1:8787` and preserve `Cf-Access-Jwt-Assertion`. The server verifies the signed assertion using the team's public keys.
4. Register `https://mcp.example.org/mcp` with your own hostname in [MCP Portal](https://developers.cloudflare.com/cloudflare-one/access-controls/ai-controls/mcp-portals/). Use Streamable HTTP and require per-user upstream authorization. Test access with both allowed and denied accounts before enabling submissions.

All users of one server share its MeTube permissions. The server keeps incoming Access assertions separate from outgoing MeTube credentials.

## Development

Run `./setup.sh` for a clean dependency install, TypeScript build and offline tests. Use `npm test` after edits. Only `npm run check` requires a live MeTube instance.

## License

[MIT](LICENSE)
