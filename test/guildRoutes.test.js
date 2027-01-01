import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import ChannelCache from '../models/ChannelCache.js'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const cookies = { discord_token: 'token' }
const ROUTES = [
  ['GET', ''],
  ['GET', '/100'],
  ['GET', '/100/channels'],
  ['GET', '/100/roles'],
  ['POST', '/100/settings'],
  ['GET', '/100/rolemenus'],
  ['POST', '/100/rolemenus'],
  ['GET', '/100/leaderboard'],
  ['POST', '/100/leaderboard'],
  ['GET', '/100/giveaways'],
  ['POST', '/100/giveaways'],
  ['GET', '/100/giveaways'],
  ['POST', '/100/giveaways'],
  ['GET', '/100/live'],
  ['GET', '/100/ticket-panel'],
  ['POST', '/100/ticket-panel'],
  ['GET', '/100/tickets'],
  ['POST', '/100/tickets'],
]

let discordStatus

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  process.env.BOT_TOKEN = 'bot-token'
  discordStatus = 200
  mock.method(mongoose, 'connect', async () => mongoose)
  mock.method(GuildCache, 'findOne', async () => null)
  mock.method(GuildCache, 'findOneAndUpdate', async () => null)
  mock.method(ChannelCache, 'findOne', async () => null)
  mock.method(ChannelCache, 'findOneAndUpdate', async () => null)
  mock.method(GuildSettings, 'findOne', async () => new GuildSettings({ guildId: '100' }))
  mock.method(globalThis, 'fetch', async () =>
    Response.json([{ id: '100', name: 'Server', permissions: '32' }], { status: discordStatus })
  )
})

const breakDatabase = () =>
  mock.method(mongoose, 'connect', async () => {
    throw new mongoose.Error.MongooseServerSelectionError('down')
  })

test('every route refuses other methods, signed in or not', async () => {
  for (const path of new Set(ROUTES.map(([, path]) => path))) {
    const allowed = ROUTES.filter((route) => route[1] === path).map(([method]) => method)
    for (const method of ['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'constructor']) {
      if (allowed.includes(method)) continue
      for (const options of [{}, { cookies }]) {
        const response = await requestGuilds(method, path, options)
        const expected = { status: 405, body: { error: 'Method not allowed' } }
        assert.deepEqual(response, expected, `${method} ${path}`)
      }
    }
  }
})

test('a browser may ask before it sends a request from another origin', async () => {
  for (const [, path] of ROUTES) assert.equal((await requestGuilds('OPTIONS', path)).status, 200, path)
})

test('every route needs a login, also while the database is down', async () => {
  const check = async () => {
    for (const [method, path] of ROUTES) {
      const response = await requestGuilds(method, path, { body: {} })
      const expected = { status: 401, body: { error: 'Not authenticated' } }
      assert.deepEqual(response, expected, `${method} ${path}`)
    }
  }
  await check()
  breakDatabase()
  await check()
})

test('every route reports a database that is down', async () => {
  breakDatabase()
  const messages = {
    '/100/rolemenus': 'Role menus are unavailable right now. Try again later.',
    '/100/leaderboard': 'Leveling is unavailable right now. Try again later.',
    '/100/giveaways': 'Giveaways are unavailable right now. Try again later.',
    '/100/giveaways': 'Giveaways are unavailable right now. Try again later.',
    '/100/live': 'Live alerts are unavailable right now. Try again later.',
    '/100/ticket-panel': 'Tickets are unavailable right now. Try again later.',
    '/100/tickets': 'Tickets are unavailable right now. Try again later.',
  }
  for (const [method, path] of ROUTES) {
    const response = await requestGuilds(method, path, { cookies, body: {} })
    const expected = messages[path]
      ? { status: 503, body: { error: messages[path] } }
      : { status: 500, body: { error: 'Failed to fetch guilds' } }
    assert.deepEqual(response, expected, `${method} ${path}`)
  }
})

test("every route passes on Discord's refusal to list the servers of the user", async () => {
  // The ticket inbox asks for roles instead. test/ticketApi.test.js covers that
  const routes = ROUTES.filter(([, path]) => path !== '/100/tickets')
  for (discordStatus of [401, 429, 500]) {
    for (const [method, path] of routes) {
      const response = await requestGuilds(method, path, { cookies, body: {} })
      const expected = { status: discordStatus, body: { error: 'Failed to fetch guilds' } }
      assert.deepEqual(response, expected, `${method} ${path}`)
    }
  }
})

test('settings that cannot be read or saved are an internal error', async () => {
  const fail = async () => {
    throw new mongoose.mongo.MongoNetworkError('down')
  }
  mock.method(GuildSettings, 'findOne', fail)
  mock.method(GuildSettings, 'findOneAndUpdate', fail)
  const expected = { status: 500, body: { error: 'Internal server error' } }
  assert.deepEqual(await requestGuilds('GET', '/100', { cookies }), expected)
  const body = { prefix: '?' }
  assert.deepEqual(await requestGuilds('POST', '/100/settings', { cookies, body }), expected)
})

test('channels and roles that cannot be loaded are an empty list with a warning', async () => {
  const listGuilds = fetch
  mock.method(globalThis, 'fetch', async (url, options) =>
    url.endsWith('/users/@me/guilds') ? listGuilds(url, options) : Response.json({}, { status: 403 })
  )
  for (const resource of ['channels', 'roles']) {
    const { status, body } = await requestGuilds('GET', `/100/${resource}`, { cookies })
    assert.deepEqual([status, body[resource]], [200, []])
    assert.ok(body.warning)
  }
})
