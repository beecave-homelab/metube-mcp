import test from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from './metube.js'

async function connect(
  t: import('node:test').TestContext,
  env: NodeJS.ProcessEnv,
  request: import('./metube.js').RequestFn,
) {
  const [a, b] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test', version: '1' })
  await createServer({ METUBE_URL: 'https://metube.example.org/media/', ...env }, request).connect(a)
  await client.connect(b)
  t.after(() => client.close())
  return client
}

test('read-only discovery, authenticated pagination and metadata filtering', async (t) => {
  const client = await connect(
    t,
    { CF_ACCESS_CLIENT_ID: 'id', CF_ACCESS_CLIENT_SECRET: 'secret' },
    async (url, opts) => {
      assert.equal(url, 'https://metube.example.org/media/history')
      assert.equal(opts.headers['CF-Access-Client-Secret'], 'secret')
      assert.equal(opts.headers['CF-Access-Client-Id'], 'id')
      assert.equal(opts.redirect, 'manual')
      return new Response(
        JSON.stringify({
          done: [{}, { title: 'Example', url: 'private' }, {}],
        }),
      )
    },
  )
  assert.deepEqual((await client.listTools()).tools.map((x) => x.name).sort(), [
    'metube_history',
    'metube_version',
  ])
  const result = await client.callTool({
    name: 'metube_history',
    arguments: { section: 'done', offset: 1, limit: 1 },
  })
  assert.deepEqual(JSON.parse(textOf(result)), {
    section: 'done',
    offset: 1,
    total: 3,
    items: [{ title: 'Example' }],
  })
})

test('redirects and HTML never expose response contents', async (t) => {
  for (const status of [302, 200, 403, 500]) {
    const client = await connect(
      t,
      {},
      async () => new Response('private', { status }),
    )
    const result = await client.callTool({
      name: 'metube_version',
      arguments: {},
    })
    assert.equal(result.isError, true)
    assert.doesNotMatch(textOf(result), /private/)
  }
})

test('opt-in submission validates URLs and defaults to pending', async (t) => {
  const calls: unknown[] = []
  const client = await connect(
    t,
    { METUBE_ALLOW_ADD: 'true' },
    async (url, opts) => {
      calls.push([url, opts.method, JSON.parse(String(opts.body))])
      return Response.json({ status: 'ok' })
    },
  )
  const add = (url: string) =>
    client.callTool({ name: 'metube_add', arguments: { url } })
  for (const url of [
    'http://youtu.be/test',
    'https://127.0.0.1/test',
    'https://youtu.be.evil.org/test',
    'https://youtu.be/test?list=a',
    'https://youtu.be:8080/test',
    'file:///tmp/test',
    'https://user:pass@example.org',
  ])
    assert.ok((await add(url)).isError)
  const url = 'https://youtu.be/example'
  assert.ok(!(await add(url)).isError)
  assert.deepEqual(calls, [
    [
      'https://metube.example.org/media/add',
      'POST',
      {
        url,
        format: 'any',
        quality: 'best',
        auto_start: false,
        playlist_item_limit: 1,
      },
    ],
  ])
})

function textOf(result: unknown) {
  return z
    .object({ content: z.array(z.object({ text: z.string() })) })
    .parse(result).content[0].text
}
import { z } from 'zod'

test('unexpected arguments and automatic starts never reach MeTube', async (t) => {
  let requests = 0
  const client = await connect(t, { METUBE_ALLOW_ADD: 'true' }, async () => {
    requests++
    return Response.json({ status: 'ok' })
  })
  for (const extra of [
    { auto_start: true },
    { folder: 'private' },
    { playlist_item_limit: 100 },
  ]) {
    const result = await client.callTool({
      name: 'metube_add',
      arguments: { url: 'https://youtu.be/example', ...extra },
    })
    assert.equal(result.isError, true)
  }
  assert.equal(requests, 0)
})
test('oversized response is bounded', async (t) => {
  const client = await connect(t, {}, async () =>
    Response.json({ version: 'dev', padding: 'x'.repeat(65536) }),
  )
  const result = await client.callTool({
    name: 'metube_version',
    arguments: {},
  })
  assert.ok(result.isError)
  assert.match(textOf(result), /too large/)
})

test('rejects unsafe upstream configuration before making requests', () => {
  for (const METUBE_URL of ['http://example.org','https://user@example.org','https://example.org/?key=x','file:///tmp/test']) {
    assert.throws(() => createServer({ METUBE_URL }))
  }
  assert.throws(() => createServer({ CF_ACCESS_CLIENT_ID: 'id', CF_ACCESS_CLIENT_SECRET: 'secret' }))
})
