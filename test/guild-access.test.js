import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import ChannelCache from '../models/ChannelCache.js'
import RoleMenu from '../models/RoleMenu.js'
import listGuilds from '../api/guilds/index.js'
import getGuild from '../api/guilds/[guildId]/index.js'
import getChannels from '../api/guilds/[guildId]/channels.js'
import getRoles from '../api/guilds/[guildId]/roles.js'
import saveSettings from '../api/guilds/[guildId]/settings.js'
import roleMenus from '../api/guilds/[guildId]/rolemenus.js'
import leaderboard from '../api/guilds/[guildId]/leaderboard.js'

const MANAGE_GUILD = '32'
const guild = (id, permissions = MANAGE_GUILD) => ({ id, name: id, permissions })

// What Discord returns for each access token. Any other token gets a 401.
const DISCORD_GUILDS = {
  'victim-token': [guild('victim-guild')],
  'attacker-token': [guild('attacker-guild')],
  'admin-token': [guild('victim-guild', '8')],
  'member-token': [guild('victim-guild', '0')],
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

async function request(handler, { token, sessionId, guildId, method = 'GET', body }) {
  const cookies = { discord_token: token }
  if (sessionId) cookies.discord_session = forgedSession(sessionId)
  const result = {}
  const res = {
    setHeader() {},
    status(code) {
      result.status = code
      return this
    },
    json(value) {
      result.body = value
      return this
    },
  }
  await handler({ method, headers: {}, cookies, query: { guildId }, body }, res)
  return result
}

const guildIds = (response) => response.body.guilds?.map(({ id }) => id)

for (const [name, sessionId] of [
  ['a known user ID', 'victim'],
  ['a query operator', { $gt: '' }],
]) {
  test(`a session cookie forged with ${name} cannot reach a cached user's guilds`, async () => {
    await request(listGuilds, { token: 'victim-token', sessionId: 'victim' })
    const forged = { token: 'made-up', sessionId, guildId: 'victim-guild' }

    assert.equal((await request(listGuilds, forged)).status, 401)
    assert.equal((await request(getGuild, forged)).status, 401)
    assert.equal((await request(getChannels, forged)).status, 401)
    const save = { ...forged, method: 'POST', body: { prefix: 'X' } }
    assert.equal((await request(saveSettings, save)).status, 401)
    assert.deepEqual(settingsDocs, [])
  })
}

test("one user's token cannot replace another user's cached guilds", async () => {
  await request(listGuilds, { token: 'attacker-token', sessionId: 'victim' })
  const response = await request(listGuilds, { token: 'victim-token', sessionId: 'victim' })
  assert.deepEqual(guildIds(response), ['victim-guild'])
})

test('a valid token is enough, and a repeat request is served from cache', async () => {
  for (let i = 0; i < 2; i++) {
    const response = await request(listGuilds, { token: 'victim-token' })
    assert.deepEqual(guildIds(response), ['victim-guild'])
  }
  assert.equal(fetch.mock.callCount(), 1)
})

test('a request without a token is rejected', async () => {
  assert.equal((await request(listGuilds, { sessionId: 'victim' })).status, 401)
})

test('every guild endpoint requires Manage Server or Administrator', async () => {
  for (const [name, handler, method, allowed = 200] of [
    ['details', getGuild, 'GET'],
    ['channels', getChannels, 'GET'],
    ['roles', getRoles, 'GET'],
    ['settings', saveSettings, 'POST'],
    ['role menus', roleMenus, 'GET'],
    // 409 because leveling is off, which only managers get to see
    ['leaderboard', leaderboard, 'GET', 409],
    ['leaderboard changes', leaderboard, 'POST', 409],
  ]) {
    const as = async (token, guildId = 'victim-guild') =>
      (await request(handler, { token, sessionId: token, guildId, method, body: {} })).status
    assert.equal(await as('member-token'), 403, `${name} member`)
    assert.equal(await as('attacker-token'), 404, `${name} non-member`)
    assert.equal(await as('admin-token'), allowed, `${name} administrator`)
    assert.equal(await as('victim-token'), allowed, `${name} manager`)
  }
})

test('saving settings writes only editable fields to the guild in the URL', async () => {
  const response = await request(saveSettings, {
    token: 'attacker-token',
    sessionId: 'attacker',
    guildId: 'attacker-guild',
    method: 'POST',
    body: { guildId: 'other-guild', $unset: { prefix: 1 }, prefix: '?', antiSpam: false },
  })
  assert.equal(response.status, 200)
  assert.deepEqual(settingsDocs, [{ guildId: 'attacker-guild', prefix: '?', antiSpam: false }])
})
