import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'

const client = new Client({ name: 'metube-check', version: '1' })
const env: Record<string, string> = {}
for (const key of ['METUBE_URL', 'CF_ACCESS_CLIENT_ID', 'CF_ACCESS_CLIENT_SECRET'])
  if (process.env[key]) env[key] = process.env[key]
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('./server.js', import.meta.url))],
      env,
    }),
  )
  console.log(
    (await client.listTools()).tools.map((tool) => tool.name).join(', '),
  )
  const result = await client.callTool({
    name: 'metube_history',
    arguments: { limit: 1 },
  })
  if (result.isError) {
    console.error('MeTube queue check failed.')
    process.exitCode = 1
  } else console.log('MeTube queue accessible.')
} finally {
  await client.close()
}
