import { after, before, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import Giveaway from '../models/Giveaway.js'
import GiveawayEntry from '../models/GiveawayEntry.js'
import GuildCache from '../models/GuildCache.js'
import ScheduledJob from '../models/ScheduledJob.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const uri = process.env.TEST_MONGO_URI
const skip = uri ? false : 'set TEST_MONGO_URI to a throwaway MongoDB to run this'

const GUILD = '100'
const OTHER_GUILD = '200'
const MANAGER = '1001'
const MINUTE = 60_000
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/
const DAY = 24 * 60 * MINUTE

const NOT_VALID = 'The giveaway is not valid.'
const DURATION = 'Use a duration between 1 minute and 60 days, like 2d 6h.'
const LIMIT = 'This server already has 10 active giveaways. End one first.'
const NO_GIVEAWAY = "That giveaway doesn't exist."
const PENDING = 'Still working on the last change. Try again in a moment.'
const ENDED = 'This giveaway has ended.'
const RUNNING = 'This giveaway is still running. End it first.'
const NOT_A_WINNER = "That member isn't a current winner of this giveaway."
const CANNOT_POST = "I can't post in that channel. Check my permissions there."
const ROLE_GONE = 'That role no longer exists.'
const NO_DISCORD = 'Could not check the giveaway with Discord. Try again later.'
const NO_ANSWER = 'The bot has not done this yet. It may be offline.'
const UNAVAILABLE = 'Giveaways are unavailable right now. Try again later.'

const FIELDS = {
  prize: 'Steam key',
  durationMinutes: 90,
  winnerCount: 2,
  channelId: '500',
  description: 'Any game you like',
  requiredRoleId: '1',
  minAccountDays: 30,
  minServerDays: 7,
}

let nicknames // Discord's members of GUILD, from user ID to nickname
let lookups // the members Discord was asked for
let brokenPath // the path that Discord does not answer

before(async () => {
  if (skip) return
  // Never the database from .env.local
  const url = new URL(uri)
  url.pathname = '/destroyerbot_web_giveaway_test'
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
  process.env.BOT_TOKEN = 'bot-token'
  await Promise.all([Giveaway, GiveawayEntry, GuildCache, ScheduledJob].map((m) => m.deleteMany()))

  nicknames = {}
  lookups = []
  brokenPath = null
  const channel = (id, extra) => ({ id, guild_id: GUILD, type: 0, name: 'games', ...extra })
  const channels = {
    500: channel('500'),
    502: channel('502', { type: 2 }),
    505: channel('505', { type: 5 }),
    600: channel('600', { guild_id: OTHER_GUILD }),
  }
  mock.method(globalThis, 'fetch', async (url, { headers }) => {
    const path = url.replace(/^https:\/\/discord\.com\/api(\/v10)?/, '')
    if (path === brokenPath) return Response.json({}, { status: 500 })
    const user = headers.Authorization
    if (path === '/users/@me/guilds') {
      const permissions = { 'Bearer manager': '32', 'Bearer admin': '8' }[user] ?? '0'
      return Response.json([{ id: GUILD, name: 'Server', permissions }])
    }
    if (path === '/users/@me') {
      return Response.json({ id: user === 'Bearer manager' ? MANAGER : 'bot' })
    }
    assert.equal(user, 'Bot bot-token')
    if (path === `/guilds/${GUILD}`) {
      const role = (id, position) => ({ id, name: `role ${id}`, position, permissions: '0' })
      return Response.json({ owner_id: 'owner', roles: [role(GUILD, 0), role('1', 1)] })
    }
    const [, kind, id] = path.match(/^\/(channels|guilds\/100\/members)\/(\w+)$/)
    if (kind === 'channels') {
      const found = channels[id]
      return Response.json(found ?? { code: 10003 }, { status: found ? 200 : 404 })
    }
    if ([MANAGER, 'bot'].includes(id)) return Response.json({ roles: [] })
    lookups.push(id)
    const nick = nicknames[id]
    return nick
      ? Response.json({ user: { id, username: nick }, nick, joined_at: '2024-05-06T07:08:09Z' })
      : Response.json({ code: 10007 }, { status: 404 })
  })
})

const request = ({ method = 'GET', body, token = 'manager', guildId = GUILD } = {}) =>
  requestGuilds(method, `/${guildId}/giveaways`, {
    body,
    // The name in this cookie can be forged
    cookies: { discord_user: '{"id":"666"}', ...(token && { discord_token: token }) },
  })
const post = (body) => request({ method: 'POST', body })
const start = (changes) => post({ action: 'start', giveaway: { ...FIELDS, ...changes } })
const list = async () => (await request()).body.giveaways
const refused = (status, error) => ({ status, body: { error } })
const done = { status: 200, body: { success: true } }

const give = (fields) =>
  Giveaway.create({
    guildId: GUILD,
    channelId: '500',
    messageId: '900',
    hostId: MANAGER,
    prize: 'Prize',
    status: 'active',
    endsAt: new Date(Date.now() + DAY),
    deleteAt: new Date(Date.now() + 31 * DAY),
    ...fields,
  })
const giveEnded = (fields) =>
  give({ status: 'ended', endedAt: new Date(), winnerIds: ['11', '12'], ...fields })
const stored = ({ id }) => Giveaway.findById(id).lean()
const jobs = () => ScheduledJob.find().sort({ _id: 1 }).lean()
const enter = (giveaway, userId) =>
  GiveawayEntry.create({ giveawayId: giveaway._id, userId, deleteAt: giveaway.deleteAt })

const assertJob = async (giveawayId) => {
  const [job, ...others] = await jobs()
  assert.deepEqual(others, [])
  const { type, guildId, status, attempts, data, runAt } = job
  assert.deepEqual(
    { type, guildId, status, attempts, data },
    { type: 'giveaway-request', guildId: GUILD, status: 'pending', attempts: 0, data: { giveawayId } }
  )
  assert.ok(Math.abs(runAt - Date.now()) < MINUTE)
}

test('a start stores the giveaway and asks the bot to post it', { skip }, async () => {
  const body = { action: 'start', giveaway: { ...FIELDS, hostId: '666', status: 'ended' }, hostId: '666' }
  assert.deepEqual(await post(body), done)
  const [giveaway, ...others] = await Giveaway.find().lean()
  assert.deepEqual(others, [])
  const { _id, __v, createdAt, updatedAt, endsAt, deleteAt, request, ...fields } = giveaway
  const { durationMinutes, ...given } = FIELDS
  assert.deepEqual(fields, {
    ...given,
    guildId: GUILD,
    messageId: null,
    hostId: MANAGER,
    status: 'starting',
    winnerIds: [],
    pastWinnerIds: [],
    endedAt: null,
    problem: null,
    announcement: null,
  })
  assert.ok(Math.abs(endsAt - Date.now() - 90 * MINUTE) < MINUTE)
  assert.equal(deleteAt - endsAt, 30 * DAY)
  assert.deepEqual([request.action, request.userId], ['start', null])
  assert.match(request.id, UUID)
  assert.ok(Math.abs(request.requestedAt - Date.now()) < MINUTE)
  await assertJob(String(_id))
})

test('values exactly at each limit can be started', { skip }, async () => {
  for (const changes of [
    { durationMinutes: 1, winnerCount: 1, minAccountDays: 0, minServerDays: 0 },
    { durationMinutes: 86_400, winnerCount: 20, minAccountDays: 3650, minServerDays: 3650 },
    { prize: 'x'.repeat(100), description: 'x'.repeat(2000) },
    { description: '', requiredRoleId: null },
  ]) {
    assert.deepEqual(await start(changes), done, JSON.stringify(changes))
  }
  await start({ prize: '  Trimmed  ' })
  assert.equal(await Giveaway.countDocuments({ prize: 'Trimmed' }), 1)
})

test('a giveaway with a value that is not allowed is not started', { skip }, async () => {
  const WINNERS = 'The number of winners must be a whole number from 1 to 20.'
  const DAYS = 'The days must be a whole number from 0 to 3,650.'
  const bad = {
    prize: [
      ['', 'Write what the prize is.'],
      ['  \n', 'Write what the prize is.'],
      ['x'.repeat(101), 'The prize can be up to 100 characters.'],
      ...[undefined, null, 5, ['x'], { $ne: null }].map((value) => [value, NOT_VALID]),
    ],
    description: [
      ['x'.repeat(2001), 'The description can be up to 2,000 characters.'],
      ...[undefined, null, 5, ['x']].map((value) => [value, NOT_VALID]),
    ],
    durationMinutes: [undefined, null, 0, -5, 1.5, 86_401, '60', [60], { $gt: 0 }].map((value) => [
      value,
      DURATION,
    ]),
    winnerCount: [undefined, null, 0, 21, 1.5, '2', [2]].map((value) => [value, WINNERS]),
    minAccountDays: [undefined, null, -1, 3651, 1.5, '2', [2]].map((value) => [value, DAYS]),
    minServerDays: [undefined, null, -1, 3651, 1.5, '2', [2]].map((value) => [value, DAYS]),
    requiredRoleId: [
      ...[undefined, '', 'role', 1, ['1'], { $ne: null }].map((value) => [value, NOT_VALID]),
      ...['999', GUILD].map((value) => [value, ROLE_GONE]),
    ],
    channelId: [
      ...[undefined, null, '', '../1', 500, ['500']].map((value) => [
        value,
        'Pick a channel for the giveaway.',
      ]),
      ...['502', '600', '999'].map((value) => [value, CANNOT_POST]),
    ],
  }
  for (const [field, values] of Object.entries(bad)) {
    for (const [value, error] of values) {
      const response = await start({ [field]: value })
      assert.deepEqual(response, refused(400, error), `${field}: ${JSON.stringify(value)}`)
    }
  }
  for (const giveaway of [undefined, null, 'x', [], [FIELDS]]) {
    assert.deepEqual(await post({ action: 'start', giveaway }), refused(400, NOT_VALID))
  }
  assert.deepEqual([await Giveaway.countDocuments(), await jobs()], [0, []])
})

test('nothing is started while Discord cannot confirm who, where and for whom', { skip }, async () => {
  for (brokenPath of ['/users/@me', `/guilds/${GUILD}`, '/channels/500']) {
    assert.deepEqual(await start(), refused(502, NO_DISCORD), brokenPath)
  }
  assert.deepEqual([await Giveaway.countDocuments(), await jobs()], [0, []])
})

test('a server has at most 10 giveaways that start or run', { skip }, async () => {
  for (let i = 0; i < 9; i++) await give({ status: i % 2 ? 'active' : 'starting' })
  for (const status of ['ended', 'cancelled', 'failed']) await give({ status })
  for (let i = 0; i < 5; i++) await give({ guildId: OTHER_GUILD })
  assert.deepEqual(await start(), done)
  assert.deepEqual(await start(), refused(400, LIMIT))
  assert.equal(await Giveaway.countDocuments({ guildId: GUILD }), 13)
  assert.equal((await jobs()).length, 1)
})

test('two starts at the same moment cannot pass the limit together', { skip }, async () => {
  for (let i = 0; i < 9; i++) await give()
  await Promise.all([start(), start(), start()])
  const open = await Giveaway.countDocuments({ status: { $in: ['starting', 'active'] } })
  assert.ok(open <= 10, `${open} are open`)
  assert.equal((await jobs()).length, open - 9)
})

test('an end and a cancel are left to the bot', { skip }, async () => {
  for (const action of ['end', 'cancel']) {
    await ScheduledJob.deleteMany()
    const giveaway = await give({ problem: 'An older problem' })
    assert.deepEqual(await post({ action, id: giveaway.id }), done)
    const { status, request, problem, winnerIds } = await stored(giveaway)
    assert.deepEqual([status, problem, winnerIds], ['active', null, []], 'only the bot changes these')
    assert.deepEqual([request.action, request.userId], [action, null])
    await assertJob(giveaway.id)
  }
})

test('a reroll replaces all winners, or one current winner', { skip }, async () => {
  for (const [userId, asked] of [
    [undefined, null],
    [null, null],
    ['12', '12'],
  ]) {
    await ScheduledJob.deleteMany()
    const giveaway = await giveEnded()
    assert.deepEqual(await post({ action: 'reroll', id: giveaway.id, userId }), done)
    const { status, request, winnerIds } = await stored(giveaway)
    assert.deepEqual([status, winnerIds], ['ended', ['11', '12']])
    assert.deepEqual([request.action, request.userId], ['reroll', asked])
    await assertJob(giveaway.id)
  }
  const giveaway = await giveEnded({ pastWinnerIds: ['13'] })
  for (const userId of ['13', '99', '', 11, ['11'], { $ne: null }]) {
    const response = await post({ action: 'reroll', id: giveaway.id, userId })
    assert.deepEqual(response, refused(400, NOT_A_WINNER), JSON.stringify(userId))
  }
  assert.equal((await stored(giveaway)).request, null)
})

test('each action is refused in the wrong state', { skip }, async () => {
  for (const [status, action, error] of [
    ['ended', 'end', ENDED],
    ['cancelled', 'end', ENDED],
    ['failed', 'cancel', ENDED],
    ['ended', 'cancel', ENDED],
    ['active', 'reroll', RUNNING],
    ['cancelled', 'reroll', 'This giveaway has no winners to replace.'],
    ['failed', 'reroll', 'This giveaway has no winners to replace.'],
    ['starting', 'end', PENDING],
    ['starting', 'cancel', PENDING],
    ['starting', 'reroll', PENDING],
  ]) {
    const giveaway = await give({ status })
    const response = await post({ action, id: giveaway.id })
    assert.deepEqual(response, refused(409, error), `${action} ${status}`)
    assert.equal((await stored(giveaway)).request, null)
  }
  assert.deepEqual(await jobs(), [])
})

test('every action waits for a pending request', { skip }, async () => {
  const pending = (action) => ({ id: 'r1', action, userId: null, requestedAt: new Date(Date.now() - 4 * MINUTE) })
  for (const [action, giveaway] of [
    ['end', await give({ request: pending('cancel') })],
    ['cancel', await give({ request: pending('end') })],
    ['reroll', await giveEnded({ request: pending('reroll') })],
  ]) {
    const before = await stored(giveaway)
    assert.deepEqual(await post({ action, id: giveaway.id }), refused(409, PENDING), action)
    assert.deepEqual(await stored(giveaway), before)
  }
  assert.deepEqual(await jobs(), [])
  // A start makes a giveaway of its own, so it does not wait
  assert.deepEqual(await start(), done)
})

test('of two requests at the same moment only one is stored', { skip }, async () => {
  const giveaway = await give()
  const ask = (action) => post({ action, id: giveaway.id })
  const statuses = (await Promise.all([ask('end'), ask('cancel'), ask('end')])).map((r) => r.status)
  assert.deepEqual(statuses.sort(), [200, 409, 409])
  await assertJob(giveaway.id)
})

test('a request that the bot never answered is shown, and can be replaced', { skip }, async () => {
  const requestedAt = new Date(Date.now() - 6 * MINUTE)
  const giveaway = await give({ request: { id: 'r1', action: 'end', userId: null, requestedAt } })
  const shown = async () => (await list()).map((g) => [g.status, g.pendingAction, g.isLate, g.problem])
  assert.deepEqual(await shown(), [['active', null, true, NO_ANSWER]])
  assert.deepEqual(await post({ action: 'cancel', id: giveaway.id }), done)
  assert.deepEqual(await shown(), [['active', 'cancel', false, null]])
  await assertJob(giveaway.id)
})

test('a giveaway can be in an announcement channel, as in Discord', { skip }, async () => {
  assert.deepEqual(await start({ channelId: '505' }), done)
  assert.equal((await Giveaway.findOne()).channelId, '505')
})

test('IDs of other servers, unknown ones and objects are refused', { skip }, async () => {
  const other = await giveEnded({ guildId: OTHER_GUILD })
  const running = await give({ guildId: OTHER_GUILD })
  const own = await give()
  for (const action of ['end', 'cancel', 'reroll']) {
    for (const id of [
      other.id,
      running.id,
      '65f0000000000000000000a1',
      'x',
      '',
      undefined,
      null,
      5,
      [own.id],
      { $ne: null },
      { _id: own.id },
      // Mongoose takes this for an ObjectId
      { _bsontype: 'ObjectId', id: own.id },
    ]) {
      const response = await post({ action, id })
      assert.deepEqual(response, refused(404, NO_GIVEAWAY), `${action} ${JSON.stringify(id)}`)
    }
  }
  for (const giveaway of [other, running, own]) assert.equal((await stored(giveaway)).request, null)
  assert.deepEqual(await jobs(), [])
})

test('unknown actions are refused', { skip }, async () => {
  const { id } = await give()
  for (const body of [undefined, null, 'x', {}, { id }, { action: 'constructor', id }, { action: ['end'], id }]) {
    assert.deepEqual(await post(body), refused(400, 'Unknown action'), JSON.stringify(body))
  }
})

test('a request is undone when the bot cannot be asked', { skip }, async () => {
  mock.method(ScheduledJob, 'create', async () => {
    throw new mongoose.mongo.MongoNetworkError('down')
  })
  assert.deepEqual(await start(), refused(503, UNAVAILABLE))
  assert.equal(await Giveaway.countDocuments(), 0)
  for (const [action, giveaway] of [
    ['end', await give()],
    ['cancel', await give()],
    ['reroll', await giveEnded()],
  ]) {
    assert.deepEqual(await post({ action, id: giveaway.id }), refused(503, UNAVAILABLE), action)
    assert.equal((await stored(giveaway)).request, null)
  }
})

test('the list shows open giveaways by end time, then finished ones, newest first', { skip }, async () => {
  const at = (days) => new Date(Date.now() + days * DAY)
  await give({ prize: 'later', endsAt: at(2) })
  await give({ prize: 'sooner', endsAt: at(1), status: 'starting' })
  await giveEnded({ prize: 'old', endedAt: at(-2) })
  await give({ prize: 'failed now', endsAt: at(9), status: 'failed', problem: 'No access' })
  await give({ prize: 'new', endedAt: at(-1), status: 'cancelled' })
  await give({ prize: 'secret', guildId: OTHER_GUILD })
  const prizes = async () => (await list()).map(({ prize }) => prize)
  assert.deepEqual(await prizes(), ['sooner', 'later', 'failed now', 'new', 'old'])

  for (let i = 1; i <= 25; i++) await giveEnded({ prize: `bulk ${i}`, endedAt: at(-3 - i) })
  const shown = await prizes()
  assert.equal(shown.length, 27, 'the newest 25 that finished, after the open ones')
  assert.equal(shown.at(-1), 'bulk 22')
})

test('a listed giveaway has everything the page shows', { skip }, async () => {
  nicknames = { 21: 'Ann' }
  const { durationMinutes, ...fields } = FIELDS
  const giveaway = await giveEnded({
    ...fields,
    winnerIds: ['21', '22'],
    pastWinnerIds: ['23'],
    problem: 'There are no other valid entries to pick from.',
  })
  for (const userId of ['21', '22', '23']) await enter(giveaway, userId)
  await enter(await give({ guildId: OTHER_GUILD }), '21')
  assert.deepEqual(await list(), [
    {
      ...fields,
      id: giveaway.id,
      messageId: '900',
      hostId: MANAGER,
      endsAt: giveaway.endsAt.toISOString(),
      endedAt: giveaway.endedAt.toISOString(),
      status: 'ended',
      entryCount: 3,
      winners: [
        { id: '21', name: 'Ann' },
        { id: '22', name: null },
      ],
      pendingAction: null,
      isLate: false,
      problem: 'There are no other valid entries to pick from.',
    },
  ])
})

test('a page that asks again and again does not flood Discord with lookups', { skip }, async () => {
  const winnerIds = Array.from({ length: 12 }, (_, i) => String(31 + i))
  nicknames = Object.fromEntries(winnerIds.map((id) => [id, `name ${id}`]))
  await giveEnded({ winnerIds })
  const named = async () => {
    const { giveaways, hasMoreNames } = (await request()).body
    return [giveaways[0].winners.filter(({ name }) => name).length, hasMoreNames]
  }
  assert.deepEqual(await named(), [10, true])
  assert.equal(lookups.length, 10)
  assert.deepEqual(await named(), [12, false])
  await list()
  assert.deepEqual(lookups.sort(), winnerIds)
})

test('the page is not told to ask for names again while Discord does not answer', { skip }, async () => {
  await giveEnded({ winnerIds: ['61'] })
  brokenPath = `/guilds/${GUILD}/members/61`
  const { giveaways, hasMoreNames } = (await request()).body
  assert.deepEqual([giveaways[0].winners, hasMoreNames], [[{ id: '61', name: null }], false])
})

test('only people who can manage the server see or change giveaways', { skip }, async () => {
  const running = await give()
  const ended = await giveEnded()
  const bodies = [
    { action: 'start', giveaway: FIELDS },
    { action: 'end', id: running.id },
    { action: 'cancel', id: running.id },
    { action: 'reroll', id: ended.id },
  ]
  for (const [options, status] of [
    [{ token: null }, 401],
    [{ token: 'member' }, 403],
    [{ guildId: OTHER_GUILD }, 404],
  ]) {
    assert.equal((await request(options)).status, status)
    for (const body of bodies) {
      assert.equal((await request({ method: 'POST', body, ...options })).status, status, body.action)
    }
  }
  assert.equal(await Giveaway.countDocuments({ request: { $ne: null } }), 0)
  assert.equal(await Giveaway.countDocuments(), 2)
  assert.deepEqual(await jobs(), [])
  assert.equal((await request({ token: 'admin' })).status, 200)
})
