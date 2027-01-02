import { after, before, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import ScheduledJob from '../models/ScheduledJob.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const uri = process.env.TEST_MONGO_URI
const skip = uri ? false : 'set TEST_MONGO_URI to a throwaway MongoDB to run this'

const GUILD = '100'
const MINUTE = 60_000
const PICK_A_CHANNEL = 'Pick a channel for the panel and save your settings first.'
const ADD_A_TYPE = 'Add a ticket type first.'
const NO_ANSWER = 'The bot has not done this yet. It may be offline.'
const UNAVAILABLE = 'Tickets are unavailable right now. Try again later.'
const TYPE = { id: 'aaa111', name: 'Support', staffRoleIds: ['1'] }

before(async () => {
  if (skip) return
  // Never the database from .env.local
  const url = new URL(uri)
  url.pathname = '/destroyerbot_web_ticket_panel_test'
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
  await Promise.all([GuildCache, GuildSettings, ScheduledJob].map((m) => m.deleteMany()))
  mock.method(globalThis, 'fetch', async (url, { headers }) => {
    const permissions = headers.Authorization === 'Bearer manager' ? '32' : '0'
    return Response.json([{ id: GUILD, name: 'Server', permissions }])
  })
})

const request = (method, { token = 'manager', guildId = GUILD } = {}) =>
  requestGuilds(method, `/${guildId}/ticket-panel`, {
    cookies: token ? { discord_token: token } : {},
    body: {},
  })
const setUp = (tickets) =>
  GuildSettings.create({
    guildId: GUILD,
    tickets: { types: [TYPE], panelChannelId: '500', ...tickets },
  })
const job = (fields) =>
  ScheduledJob.create({ type: 'ticket-panel', guildId: GUILD, runAt: new Date(), ...fields })
const refused = (status, error) => ({ status, body: { error } })
const panel = (fields) => ({
  status: 200,
  body: { channelId: null, messageId: null, isPending: false, isLate: false, problem: null, ...fields },
})

test('the panel shows where it is posted, or that it is not', { skip }, async () => {
  assert.deepEqual(await request('GET'), panel())
  // The admin picked another channel, and the bot has not moved the message yet
  await setUp({ panelMessageId: '900', panelPostedChannelId: '400', panelProblem: 'No access.' })
  const expected = { channelId: '400', messageId: '900', problem: 'No access.' }
  assert.deepEqual(await request('GET'), panel(expected))
})

test('the button asks the bot to post the panel, which shows as pending', { skip }, async () => {
  await setUp({ panelProblem: 'No access.' })
  assert.deepEqual(await request('POST'), { status: 200, body: { success: true } })
  const [{ type, guildId, status, attempts, runAt }, ...others] = await ScheduledJob.find().lean()
  assert.deepEqual([type, guildId, status, attempts, others], ['ticket-panel', GUILD, 'pending', 0, []])
  assert.ok(Math.abs(runAt - Date.now()) < MINUTE)
  // The problem is from before
  assert.deepEqual(await request('GET'), panel({ isPending: true }))
})

test('only a recent job of this server for the panel counts as pending', { skip }, async () => {
  await setUp()
  await job({ guildId: '200' })
  await job({ type: 'giveaway-request' })
  await job({ status: 'failed' })
  assert.deepEqual(await request('GET'), panel())
  await job({ status: 'running' })
  assert.deepEqual(await request('GET'), panel({ isPending: true }))
  const createdAt = new Date(Date.now() - 6 * MINUTE)
  await ScheduledJob.updateMany({}, { $set: { createdAt } }, { timestamps: false, overwriteImmutable: true })
  assert.deepEqual(await request('GET'), panel({ isLate: true, problem: NO_ANSWER }))
})

test('a panel without a channel or a type is not posted', { skip }, async () => {
  assert.deepEqual(await request('POST'), refused(400, PICK_A_CHANNEL))
  await setUp({ types: [] })
  assert.deepEqual(await request('POST'), refused(400, ADD_A_TYPE))
  assert.equal(await ScheduledJob.countDocuments(), 0)
})

test('only people who can manage the server see or post the panel', { skip }, async () => {
  await setUp()
  for (const [options, status] of [
    [{ token: null }, 401],
    [{ token: 'member' }, 403],
    [{ guildId: '200' }, 404],
  ]) {
    for (const method of ['GET', 'POST']) assert.equal((await request(method, options)).status, status)
  }
  assert.equal(await ScheduledJob.countDocuments(), 0)
})

test('an outage is reported', { skip }, async () => {
  mock.method(GuildSettings, 'findOne', async () => {
    throw new mongoose.mongo.MongoNetworkError('down')
  })
  for (const method of ['GET', 'POST']) assert.deepEqual(await request(method), refused(503, UNAVAILABLE))
})
