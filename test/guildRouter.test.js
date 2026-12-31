import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import { createGuildRouter, loginOnly } from '../api/_guilds/router.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const cookies = { discord_token: 'token' }
const NOT_FOUND = { status: 404, body: { error: 'Not found' } }

// Echoes what each handler gets
const echo = (name) => (req, access) => ({ name, page: req.query.page, ...access })
const handler = createGuildRouter({
  '/': { methods: { GET: echo('list') }, access: loginOnly },
  '/:guildId': { methods: { GET: echo('details') } },
  '/:guildId/sample': { methods: { GET: echo('sample'), POST: echo('change') } },
  '/:guildId/staff': {
    methods: { GET: echo('staff') },
    access: async (token, guildId) => ({ staffOf: guildId }),
  },
  '/:guildId/broken': {
    methods: {
      GET() {
        throw new Error('secret detail')
      },
    },
  },
})
const send = (method, path, options) => requestGuilds(method, path, { handler, ...options })

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  mock.method(mongoose, 'connect', async () => mongoose)
  mock.method(GuildCache, 'findOne', async () => null)
  mock.method(GuildCache, 'findOneAndUpdate', async () => null)
  mock.method(globalThis, 'fetch', async () =>
    Response.json([
      { id: '100', name: 'Managed', permissions: '32' },
      { id: '200', name: 'Member only', permissions: '0' },
    ])
  )
})

test('a route with no access rule needs a login and Manage Server', async () => {
  for (const method of ['GET', 'POST']) {
    assert.equal((await send(method, '/100/sample')).status, 401)
    assert.equal((await send(method, '/200/sample', { cookies })).status, 403)
    assert.equal((await send(method, '/300/sample', { cookies })).status, 404)
    const { status, body } = await send(method, '/100/sample', { cookies })
    assert.equal(status, 200)
    assert.deepEqual([body.token, body.guildId, body.guild.name], ['token', '100', 'Managed'])
  }
})

test('a route can name another access rule, but it still needs a login', async () => {
  assert.equal((await send('GET', '/300/staff')).status, 401)
  const { status, body } = await send('GET', '/300/staff', { cookies })
  assert.deepEqual([status, body.staffOf], [200, '300'])
})

test('addresses that do not exist are not found, signed in or not', async () => {
  const paths = [
    '/100/unknown',
    '/100/constructor',
    '/100/__proto__',
    '/100/sample/deeper',
    '/100/sample/',
    '/100/',
    '/100/%73ample',
    '/abc',
    '/abc/sample',
    '/1x/sample',
    '/:guildId/sample',
    '/12%2F3/sample',
    '//sample',
    '/100//sample',
  ]
  for (const path of paths) {
    assert.deepEqual(await send('GET', path), NOT_FOUND, path)
    assert.deepEqual(await send('GET', path, { cookies }), NOT_FOUND, path)
  }
  assert.deepEqual(await requestGuilds('GET', '/100/unknown', { cookies }), NOT_FOUND)
})

test('the query cannot change which route or server a request reaches', async () => {
  // Vercel puts these in req.query in place of the parts of the address
  for (const query of [
    { guildId: '200', resource: 'staff', path: '200/staff' },
    { guildId: ['100', '200'], resource: ['sample', 'staff'] },
  ]) {
    const sent = { cookies, query: { ...query, page: '2' } }
    const { body } = await send('GET', '/100/sample?guildId=200&resource=staff', sent)
    assert.deepEqual([body.name, body.guildId, body.page], ['sample', '100', '2'])
    assert.equal((await send('GET', '?guildId=200&resource=staff', sent)).body.name, 'list')
  }
})

test('an unexpected error is logged with its route and hidden from the user', async () => {
  const response = await send('GET', '/100/broken', { cookies })
  assert.deepEqual(response, { status: 500, body: { error: 'Internal server error' } })
  assert.match(console.error.mock.calls.at(-1).arguments[0], /GET \/:guildId\/broken/)
})
