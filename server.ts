import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createServer } from './metube.js'
import { httpServer } from './http.js'

if (process.argv.includes('--http')) {
  const host = process.env.MCP_BIND ?? '127.0.0.1'
  if (!['127.0.0.1', '0.0.0.0'].includes(host)) throw Error('Invalid MCP_BIND')
  httpServer(process.env).listen(8787, host)
} else await createServer().connect(new StdioServerTransport())
