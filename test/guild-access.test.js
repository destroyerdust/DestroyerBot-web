import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import ChannelCache from '../models/ChannelCache.js'
import RoleMenu from '../models/RoleMenu.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const MANAGE_GUILD = '32'
const VICTIM_GUILD = '100'
const ATTACKER_GUILD = '200'
const guild = (id, permissions = MANAGE_GUILD) => ({ id, name: id, permissions })

// What Discord returns for each access token. Any other token gets a 401.
const DISCORD_GUILDS = {
  'victim-token': [guild(VICTIM_GUILD)],
  'attacker-token': [guild(ATTACKER_GUILD)],
  'admin-token': [guild(VICTIM_GUILD, '8')],
  'member-token': [guild(VICTIM_GUILD, '0')],
}

// In-memory collection. Supports $gt because a forged cookie can put an operator in a filter.
function fakeCollection(model) {
  const docs = []
  const matches = (doc, filter) =>
    Object.entries(filter).every(([key, want]) =>
      typeof want === 'object' ? doc[key] > want.$gt : doc[key] === want
    )
  const find = (filter) => docs.find((doc) => matches(doc, filter)) ?? null
  const read = (doc) => doc && new model(doc)
  mock.method(model, 'findOne', async (filter) => read(find(filter)))
  mock.method(model, 'findOneAndUpdate', async (filter, update) => {
    let doc = find(filter)
    if (!doc) docs.push((doc = { ...filter }))
    return read(Object.assign(doc, update.$set ?? update))
  })
  return docs
}

let settingsDocs

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  mock.method(mongoose, 'connect', async () => mongoose)
  fakeCollection(GuildCache)
  fakeCollection(ChannelCache)
  settingsDocs = fakeCollection(GuildSettings)
  mock.method(RoleMenu, 'find', async () => [])
  process.env.BOT_TOKEN = 'bot-token'
  mock.method(globalThis, 'fetch', async (url, { headers }) => {
    if (headers.Authorization === 'Bot bot-token') {
      return Response.json([{ id: 'c1', name: 'staff-only', position: 0, type: 0 }])
    }
    const guilds = DISCORD_GUILDS[headers.Authorization.replace('Bearer ', '')]
    return Response.json(guilds ?? {}, { status: guilds ? 200 : 401 })
  })
})

const forgedSession = (id) => Buffer.from(JSON.stringify({ id })).toString('base64')

function request(method, path, { token, sessionId, body }) {
  const cookies = { discord_token: token }
  if (sessionId) cookies.discord_session = forgedSession(sessionId)
  return requestGuilds(method, path, { cookies, body })
}

const listGuilds = (options) => request('GET', '', options)
const guildIds = (response) => response.body.guilds?.map(({ id }) => id)

for (const [name, sessionId] of [
  ['a known user ID', 'victim'],
  ['a query operator', { $gt: '' }],
]) {
  test(`a session cookie forged with ${name} cannot reach a cached user's guilds`, async () => {
    await listGuilds({ token: 'victim-token', sessionId: 'victim' })
    const forged = { token: 'made-up', sessionId }

    assert.equal((await listGuilds(forged)).status, 401)
    assert.equal((await request('GET', `/${VICTIM_GUILD}`, forged)).status, 401)
    assert.equal((await request('GET', `/${VICTIM_GUILD}/channels`, forged)).status, 401)
    const save = { ...forged, body: { prefix: 'X' } }
    assert.equal((await request('POST', `/${VICTIM_GUILD}/settings`, save)).status, 401)
    assert.deepEqual(settingsDocs, [])
  })
}

test("one user's token cannot replace another user's cached guilds", async () => {
  await listGuilds({ token: 'attacker-token', sessionId: 'victim' })
  const response = await listGuilds({ token: 'victim-token', sessionId: 'victim' })
  assert.deepEqual(guildIds(response), [VICTIM_GUILD])
})

test('a valid token is enough, and a repeat request is served from cache', async () => {
  for (let i = 0; i < 2; i++) {
    const response = await listGuilds({ token: 'victim-token' })
    assert.deepEqual(guildIds(response), [VICTIM_GUILD])
  }
  assert.equal(fetch.mock.callCount(), 1)
})

test('a request without a token is rejected', async () => {
  assert.equal((await listGuilds({ sessionId: 'victim' })).status, 401)
})

test('a login that Discord no longer accepts is rejected by every guild endpoint', async () => {
  const token = 'victim-token'
  const requests = [
    ['GET', ''],
    ['GET', `/${VICTIM_GUILD}`],
    ['GET', `/${VICTIM_GUILD}/channels`],
    ['GET', `/${VICTIM_GUILD}/roles`],
    ['POST', `/${VICTIM_GUILD}/settings`],
    ['GET', `/${VICTIM_GUILD}/rolemenus`],
    ['GET', `/${VICTIM_GUILD}/leaderboard`],
  ]
  assert.equal((await listGuilds({ token })).status, 200)

  const now = Date.now()
  mock.method(Date, 'now', () => now + 6 * 60 * 1000) // The server list is cached for 5 minutes
  mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 401 }))
  for (const [method, path] of requests) {
    assert.equal((await request(method, path, { token, body: {} })).status, 401, `${method} ${path}`)
  }
})

test('every guild endpoint requires Manage Server or Administrator', async () => {
  for (const [name, method, resource, allowed = 200] of [
    ['details', 'GET', ''],
    ['channels', 'GET', '/channels'],
    ['roles', 'GET', '/roles'],
    ['settings', 'POST', '/settings'],
    ['role menus', 'GET', '/rolemenus'],
    // 409 because leveling is off, which only managers get to see
    ['leaderboard', 'GET', '/leaderboard', 409],
    ['leaderboard changes', 'POST', '/leaderboard', 409],
  ]) {
    const as = async (token) =>
      (await request(method, `/${VICTIM_GUILD}${resource}`, { token, sessionId: token, body: {} })).status
    assert.equal(await as('member-token'), 403, `${name} member`)
    assert.equal(await as('attacker-token'), 404, `${name} non-member`)
    assert.equal(await as('admin-token'), allowed, `${name} administrator`)
    assert.equal(await as('victim-token'), allowed, `${name} manager`)
  }
})

test('saving settings writes only editable fields to the guild in the URL', async () => {
  const response = await request('POST', `/${ATTACKER_GUILD}/settings`, {
    token: 'attacker-token',
    sessionId: 'attacker',
    body: { guildId: 'other-guild', $unset: { prefix: 1 }, prefix: '?', antiSpam: false },
  })
  assert.equal(response.status, 200)
  assert.deepEqual(settingsDocs, [{ guildId: ATTACKER_GUILD, prefix: '?', antiSpam: false }])
})

test('the channel list marks announcement channels, because only giveaways can use them', async () => {
  const { fetch } = globalThis
  mock.method(globalThis, 'fetch', (url, options) =>
    url.endsWith('/channels')
      ? Response.json([
          { id: 'c3', name: 'voice', position: 2, type: 2 },
          { id: 'c2', name: 'news', position: 1, type: 5 },
          { id: 'c1', name: 'chat', position: 0, type: 0 },
        ])
      : fetch(url, options)
  )
  const { body } = await request('GET', `/${VICTIM_GUILD}/channels`, { token: 'victim-token' })
  assert.deepEqual(body.channels, [
    { id: 'c1', name: 'chat', position: 0, isAnnouncement: false },
    { id: 'c2', name: 'news', position: 1, isAnnouncement: true },
  ])
})
