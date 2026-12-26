import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { httpServer } from './http.js'

test('HTTP requires strong credentials for writes and nonlocal binds', () => {
  for (const config of [
    { MCP_TOKEN: '' },
    { MCP_BIND: '0.0.0.0' },
    { METUBE_ALLOW_ADD: 'true' },
  ])
    assert.throws(() => httpServer(config))
})
for (const token of [undefined, 'a'.repeat(48)])
  test(token ? 'authenticated HTTP' : 'local read-only HTTP', async (t) => {
    const server = httpServer({ MCP_TOKEN: token }).listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => {
      server.close()
      server.closeAllConnections()
    })
    const address = server.address()
    assert.ok(address && typeof address === 'object')
    const url = new URL('http://127.0.0.1:' + address.port + '/mcp')
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (token) {
      assert.equal((await fetch(url, { method: 'POST', headers })).status, 401)
      headers.Authorization = 'Bearer ' + token
    }
    assert.equal(
      (
        await fetch(url, {
          headers: { ...headers, Origin: 'https://example.org' },
        })
      ).status,
      403,
    )
    assert.equal(
      (await fetch(url, { method: 'POST', headers, body: 'x'.repeat(17000) }))
        .status,
      413,
    )
    const client = new Client({ name: 'test', version: '1' })
    await client.connect(
      new StreamableHTTPClientTransport(url, { requestInit: { headers } }),
    )
    t.after(() => client.close())
    assert.deepEqual(
      (await client.listTools()).tools.map((x) => x.name).sort(),
      ['metube_history', 'metube_version'],
    )
  })

import { accessVerifier } from './access.js'
import { generateKeyPair, SignJWT } from 'jose'
test('Access requires a signed, current token for this team and application', async () => {
  const env = { MCP_ACCESS_TEAM: 'example', MCP_ACCESS_AUD: 'app' }
  assert.throws(() => httpServer({ ...env, MCP_TOKEN: 'x'.repeat(32) }))
  assert.throws(() => httpServer({ MCP_ACCESS_TEAM: 'example' }))
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const verify = accessVerifier(env, async () => publicKey)
  assert.ok(verify)
  const sign = (aud = 'app', exp = '5m', team = 'example') =>
    new SignJWT({ sub: 'test' })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('https://' + team + '.cloudflareaccess.com')
      .setAudience(aud)
      .setExpirationTime(exp)
      .sign(privateKey)
  await verify(await sign())
  await assert.rejects(verify(await sign('other')))
  await assert.rejects(verify(await sign('app', '-5m')))
  await assert.rejects(verify(await sign('app', '5m', 'other')))
  await assert.rejects(verify('invalid'))
})
