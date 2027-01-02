import { after, before, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import LiveChannel from '../models/LiveChannel.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const uri = process.env.TEST_MONGO_URI
const skip = uri ? false : 'set TEST_MONGO_URI to a throwaway MongoDB to run this'

const GUILD = '100'
const OTHER_GUILD = '200'
const HOUR = 60 * 60_000
const UNAVAILABLE = 'Live alerts are unavailable right now. Try again later.'

before(async () => {
  if (skip) return
  // Never the database from .env.local
  const url = new URL(uri)
  url.pathname = '/destroyerbot_web_live_test'
  process.env.MONGODB_URI = url.href
  await mongoose.connect(url.href)
})

after(async () => {
  if (skip) return
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
})

beforeEach(async () => {
  if (skip) return
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  await Promise.all([GuildCache, GuildSettings, LiveChannel].map((m) => m.deleteMany()))
  mock.method(globalThis, 'fetch', async (url, { headers }) => {
    assert.match(url, /\/users\/@me\/guilds$/, 'nothing else is asked')
    const permissions = headers.Authorization === 'Bearer manager' ? '32' : '0'
    return Response.json([{ id: GUILD, name: 'Server', permissions }])
  })
})

const request = ({ token = 'manager', guildId = GUILD } = {}) =>
  requestGuilds('GET', `/${guildId}/live`, { cookies: token ? { discord_token: token } : {} })
const follow = (streamers, fields) =>
  GuildSettings.create({ guildId: GUILD, live: { enabled: true, streamers, ...fields } })
const found = (fields) =>
  LiveChannel.create({ platform: 'twitch', names: ['ann'], platformId: '1', name: 'Ann', ...fields })
const list = async () => {
  const { status, body } = await request()
  assert.equal(status, 200)
  return body.streamers
}

test('a server without streamers gets an empty list', { skip }, async () => {
  assert.deepEqual(await request(), { status: 200, body: { streamers: [] } })
})

test('a streamer the bot has not looked up yet is being checked', { skip }, async () => {
  await follow([{ platform: 'twitch', name: 'ann' }])
  await found({ platform: 'kick' })
  await found({ names: ['bob'], platformId: '2' })
  assert.deepEqual(await list(), [
    {
      platform: 'twitch',
      name: 'ann',
      state: 'checking',
      displayName: 'ann',
      title: '',
      url: null,
    },
  ])
})

test('each state the bot stores is passed on', { skip }, async () => {
  await follow([{ platform: 'twitch', name: 'ann' }])
  const ago = (hours) => new Date(Date.now() - hours * HOUR)
  const title = 'Speedrun'
  for (const [fields, state] of [
    [{ platformId: null, problem: 'notFound' }, 'notFound'],
    [{ platformId: null, problem: 'limit' }, 'limit'],
    [{ platformId: null, problem: 'notSetUp' }, 'notSetUp'],
    [{}, 'offline'],
    [{ failingSince: ago(23) }, 'offline'],
    [{ failingSince: ago(25) }, 'failing'],
    [{ status: 'live', title, lastCheckedAt: new Date() }, 'live'],
    [{ status: 'ending', title, lastCheckedAt: new Date() }, 'offline'],
    // The bot stops checking when alerts are off everywhere, so this may be over
    [{ status: 'live', title, lastCheckedAt: ago(2) }, 'offline'],
  ]) {
    await LiveChannel.deleteMany()
    await found(fields)
    const [streamer] = await list()
    assert.equal(streamer.state, state, JSON.stringify(fields))
    assert.equal(streamer.title, state === 'live' ? title : '')
  }
})

test('streamers keep their order, and show their new name and a link', { skip }, async () => {
  const channelId = 'UCaBcDeFgHiJkLmNoPqRsT-_'
  await follow([
    { platform: 'youtube', name: '@ann' },
    { platform: 'kick', name: 'ann' },
    { platform: 'twitch', name: 'ann' },
  ])
  await found({ names: ['ann', 'annie'], name: 'Annie' })
  await found({ platform: 'kick', name: 'ann-tv' })
  await found({ platform: 'youtube', names: ['@ann'], platformId: channelId, name: 'Ann & Co' })
  assert.deepEqual(
    (await list()).map(({ platform, name, displayName, url }) => [platform, name, displayName, url]),
    [
      ['youtube', '@ann', 'Ann & Co', `https://www.youtube.com/channel/${channelId}/live`],
      ['kick', 'ann', 'ann-tv', 'https://kick.com/ann-tv'],
      ['twitch', 'ann', 'Annie', 'https://www.twitch.tv/annie'],
    ]
  )
})

test('only people who can manage the server see its streamers', { skip }, async () => {
  await follow([{ platform: 'twitch', name: 'ann' }])
  assert.equal((await request({ token: null })).status, 401)
  assert.equal((await request({ token: 'member' })).status, 403)
  assert.equal((await request({ guildId: OTHER_GUILD })).status, 404)
})

test('a database outage gives a message to try again later', { skip }, async (t) => {
  t.mock.method(LiveChannel, 'find', () => {
    throw new mongoose.mongo.MongoNetworkError('down')
  })
  await follow([{ platform: 'twitch', name: 'ann' }])
  assert.deepEqual(await request(), { status: 503, body: { error: UNAVAILABLE } })
})
