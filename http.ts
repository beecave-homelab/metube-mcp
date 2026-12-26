import { accessVerifier } from './access.js'
import { createServer as listen } from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { createServer } from './metube.js'

export function httpServer(env: NodeJS.ProcessEnv) {
  const token = env.MCP_TOKEN
  const verify = accessVerifier(env)
  if (token !== undefined && !/^[A-Za-z0-9_-]{32,128}$/.test(token))
    throw Error('Invalid MCP_TOKEN')
  if (
    !verify &&
    !token &&
    (env.MCP_BIND === '0.0.0.0' || env.METUBE_ALLOW_ADD === 'true')
  )
    throw Error('Remote binding and HTTP writes require MCP_TOKEN')
  createServer(env) // validate upstream configuration before listening
  let active = 0
  return listen(
    { requestTimeout: 15000, headersTimeout: 10000 },
    async (req, res) => {
      const end = (status: number) => {
        res.writeHead(status)
        res.end()
      }
      if (
        req.headers.origin !== undefined ||
        !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')
      )
        return end(403)
      if (req.url === '/healthz' && req.method === 'GET') return end(204)
      if (req.url !== '/mcp') return end(404)
      if (verify) {
        const jwt = req.headers['cf-access-jwt-assertion']
        if (typeof jwt !== 'string') return end(401)
        try {
          await verify(jwt)
        } catch {
          return end(401)
        }
      }
      if (token) {
        const actual = Buffer.from(req.headers.authorization ?? '')
        const expected = Buffer.from('Bearer ' + token)
        if (
          actual.length !== expected.length ||
          !timingSafeEqual(actual, expected)
        ) {
          res.setHeader('WWW-Authenticate', 'Bearer')
          return end(401)
        }
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST')
        return end(405)
      }
      if (req.headers['content-type']?.split(';')[0] !== 'application/json')
        return end(415)
      if (active >= 8) return end(503)
      active++
      const server = createServer(env)
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      })
      res.once('close', () => {
        active--
        void server.close()
      })
      try {
        const chunks: Buffer[] = []
        let bytes = 0
        for await (const chunk of req) {
          bytes += chunk.length
          if (bytes > 16384) return end(413)
          chunks.push(chunk)
        }
        const message: unknown = JSON.parse(Buffer.concat(chunks).toString())
        if (!message || typeof message !== 'object' || Array.isArray(message))
          return end(400)
        await server.connect(transport)
        await transport.handleRequest(req, res, message)
      } catch (error) {
        if (!res.headersSent) end(error instanceof SyntaxError ? 400 : 500)
        else res.end()
      }
    },
  )
}
