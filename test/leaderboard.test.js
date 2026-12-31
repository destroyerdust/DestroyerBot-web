import { after, before, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import MemberLevel from '../models/MemberLevel.js'
import ScheduledJob from '../models/ScheduledJob.js'
import handler from '../api/guilds/[guildId]/leaderboard.js'

const uri = process.env.TEST_MONGO_URI
const skip = uri ? false : 'set TEST_MONGO_URI to a throwaway MongoDB to run this'

const GUILD = '100'
const OTHER_GUILD = '200'
const ANN = '1001'
const NEW = '1002'
const SCREENED = '1003'
const BOT = '1004'
const GONE = '1005'
const JOINED = '2024-05-06T07:08:09.123000+00:00'

const OFF = 'Leveling is turned off in this server.'
const NOT_HERE = "That member isn't in this server."
const NO_DISCORD = "Discord didn't answer. Try again later."
const UNAVAILABLE = 'Leveling is unavailable right now. Try again later.'

let members // Discord's members of GUILD by user ID
let discordStatus // what Discord answers to requests about members
let limitLookups // makes Discord answer five lookups at a time, as it does in reality

const member = (id, username, extra) => ({
  user: { id, username, global_name: null, avatar: null },
  nick: null,
  avatar: null,
  joined_at: JOINED,
  pending: false,
  ...extra,
})

before(async () => {
  if (skip) return
  // Never the database from .env.local
  const url = new URL(uri)
  url.pathname = '/destroyerbot_web_leaderboard_test'
  process.env.MONGODB_URI = url.href
  await mongoose.connect(url.href)
  await Promise.all([MemberLevel.init(), ScheduledJob.init()])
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
  await Promise.all([GuildCache, GuildSettings, MemberLevel, ScheduledJob].map((m) => m.deleteMany()))
  await turnOn()

  discordStatus = 200
  limitLookups = false
  let lookups = 0
  members = [
    member(ANN, 'ann', { nick: 'Annie' }),
    member(NEW, 'andy'),
    member(SCREENED, 'andrea', { pending: true }),
    member(BOT, 'anbot', { user: { id: BOT, username: 'anbot', bot: true } }),
  ]
  mock.method(globalThis, 'fetch', async (url, { headers }) => {
    const { pathname, searchParams } = new URL(url)
    if (pathname === '/api/users/@me/guilds') {
      const permissions = { 'Bearer manager': '32', 'Bearer admin': '8' }[headers.Authorization] ?? '0'
      return Response.json([{ id: GUILD, name: 'Server', permissions }])
    }
    assert.equal(headers.Authorization, 'Bot bot-token')
    if (discordStatus !== 200) return Response.json({ code: 0 }, { status: discordStatus })
    const [, id] = pathname.match(/^\/api\/v10\/guilds\/100\/members\/(\w+)$/)
    if (id === 'search') {
      const text = searchParams.get('query').toLowerCase()
      const starts = (name) => name?.toLowerCase().startsWith(text)
      const found = members.filter(({ user, nick }) => starts(user.username) || starts(nick))
      return Response.json(found.slice(0, Number(searchParams.get('limit') ?? 1)))
    }
    if (limitLookups && ++lookups > 5) {
      setTimeout(() => (lookups = 0), 20)
      return Response.json({ code: 0, retry_after: 0.03 }, { status: 429 })
    }
    const found = members.find(({ user }) => user.id === id)
    return found ? Response.json(found) : Response.json({ code: 10007 }, { status: 404 })
  })
})

const turnOn = (leveling) =>
  GuildSettings.findOneAndUpdate(
    { guildId: GUILD },
    { $set: { leveling: { enabled: true, ...leveling } } },
    { upsert: true }
  )

async function request({ method = 'GET', query, body, token = 'manager', guildId = GUILD }) {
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
  const cookies = token ? { discord_token: token } : {}
  await handler({ method, headers: {}, cookies, query: { guildId, ...query }, body }, res)
  return result
}
const get = (query) => request({ query })
const post = (body) => request({ method: 'POST', body })
const change = (userId, operation, unit, amount) =>
  post({ action: 'change', userId, change: { operation, unit, amount } })
const reset = (userId) => post({ action: 'reset', userId })

const give = (userId, xp, extra) => MemberLevel.create({ guildId: GUILD, userId, xp, ...extra })
const stored = (userId) => MemberLevel.findOne({ guildId: GUILD, userId }).lean()
const xpOf = async (userId) => (await stored(userId))?.xp ?? null
const jobs = () => ScheduledJob.find().sort({ _id: 1 }).lean()

test('members are listed by XP, and ties by user ID, without hidden members or other servers', { skip }, async () => {
  await give('3', 100)
  await give('2', 100)
  await give(ANN, 300)
  await give('4', 900, { inGuild: false })
  await give('5', 0)
  await give('6', 900, { guildId: OTHER_GUILD })
  const { status, body } = await get()
  assert.equal(status, 200)
  assert.deepEqual(
    body.members.map(({ userId, xp, level, position }) => [userId, xp, level, position]),
    [
      [ANN, 300, 2, 1],
      ['2', 100, 1, 2],
      ['3', 100, 1, 3],
    ]
  )
  assert.deepEqual([body.page, body.pages], [1, 1])
})

test('ten members fit on a page, and a page past the end is the last one', { skip }, async () => {
  for (let i = 1; i <= 21; i++) await give(String(i), 1000 - i)
  const positions = async (page) => {
    const { body } = await get({ page })
    return [body.page, body.pages, body.members.map(({ position }) => position)]
  }
  assert.deepEqual(await positions('2'), [2, 3, [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]])
  assert.deepEqual(await positions('3'), [3, 3, [21]])
  assert.deepEqual(await positions('99'), [3, 3, [21]])
})

test('a server where nobody has XP has one empty page', { skip }, async () => {
  assert.deepEqual((await get()).body, { page: 1, pages: 1, members: [] })
})

test('names and avatars come from Discord, and a failed lookup leaves the row in place', { skip }, async () => {
  members = [
    member('1', 'one', { nick: 'Nick', avatar: 'server' }),
    member('2', 'two', { user: { id: '2', username: 'two', global_name: 'Two!', avatar: 'own' } }),
    member('4194304', 'three'),
  ]
  await give('1', 400)
  await give('2', 300)
  await give('4194304', 200)
  await give('4', 100)
  const cdn = 'https://cdn.discordapp.com'
  const looks = async () =>
    (await get()).body.members.map(({ name, username, avatarUrl }) => [name, username, avatarUrl])
  assert.deepEqual(await looks(), [
    ['Nick', 'one', `${cdn}/guilds/100/users/1/avatars/server.png?size=64`],
    ['Two!', 'two', `${cdn}/avatars/2/own.png?size=64`],
    ['three', 'three', `${cdn}/embed/avatars/1.png`],
    [null, null, null],
  ])
  discordStatus = 500
  assert.deepEqual(await looks(), Array(4).fill([null, null, null]))
})

test("every name on a page is shown within Discord's limit of five lookups at a time", { skip }, async () => {
  limitLookups = true
  members = Array.from({ length: 10 }, (_, i) => member(String(i + 1), `name ${i + 1}`))
  for (const { user } of members) await give(user.id, 100)
  const { body } = await get()
  assert.deepEqual(body.members.filter(({ name }) => name === null), [])
  assert.equal(body.members.length, 10)
})

test('search finds members with and without XP by the start of their name, but no bots', { skip }, async () => {
  await give(ANN, 300)
  const found = async (search) =>
    (await get({ search })).body.members.map(({ userId, xp, level }) => [userId, xp, level])
  assert.deepEqual(await found('an'), [
    [ANN, 300, 2],
    [NEW, 0, 0],
    [SCREENED, 0, 0],
  ])
  assert.deepEqual(await found(' Annie '), [[ANN, 300, 2]])
  assert.deepEqual(await found('nobody'), [])
})

test('every operation works with XP and with levels, and is stored', { skip }, async () => {
  for (const [from, operation, unit, amount, xp, level] of [
    [50, 'add', 'xp', 60, 110, 1],
    [50, 'remove', 'xp', 60, 0, 0],
    [50, 'set', 'xp', 4675, 4675, 10],
    [1200, 'add', 'levels', 5, 4675, 10],
    [1200, 'remove', 'levels', 3, 255, 2],
    [1200, 'set', 'levels', 5, 1150, 5],
    [1200, 'set', 'levels', 0, 0, 0],
  ]) {
    await MemberLevel.deleteMany()
    await give(ANN, from)
    const response = await change(ANN, operation, unit, amount)
    assert.deepEqual(response, { status: 200, body: { xp, level } }, `${operation} ${amount} ${unit}`)
    assert.equal(await xpOf(ANN), xp)
  }
})

test("the server's maximum level limits level changes only", { skip }, async () => {
  await turnOn({ maxLevel: 10 })
  await give(ANN, 1200)
  const refused = await change(ANN, 'set', 'levels', 11)
  assert.deepEqual(refused, { status: 400, body: { error: 'The maximum level is 10.' } })
  assert.equal(await xpOf(ANN), 1200)
  assert.equal((await change(ANN, 'add', 'levels', 50)).body.level, 10)
  assert.equal((await change(ANN, 'add', 'xp', 5000)).body.xp, 9675)
  assert.equal((await change(ANN, 'add', 'levels', 1)).body.xp, 9675)
})

test('the first XP of a member stores when they joined, and hides them during rules screening', { skip }, async () => {
  await change(NEW, 'add', 'xp', 10)
  await change(SCREENED, 'add', 'xp', 10)
  const fields = async (id) => {
    const { xp, inGuild, joinedAt, lastXpAt } = await stored(id)
    return [xp, inGuild, joinedAt.getTime(), lastXpAt]
  }
  assert.deepEqual(await fields(NEW), [10, true, Date.parse(JOINED), null])
  assert.deepEqual(await fields(SCREENED), [10, false, Date.parse(JOINED), null])
})

test('a change keeps what only the bot decides', { skip }, async () => {
  const kept = { inGuild: false, joinedAt: new Date(5), lastXpAt: new Date(6) }
  await give(ANN, 10, kept)
  await change(ANN, 'add', 'xp', 10)
  const { inGuild, joinedAt, lastXpAt, xp } = await stored(ANN)
  assert.deepEqual({ inGuild, joinedAt, lastXpAt, xp }, { ...kept, xp: 20 })
})

test('changes and messages at the same moment are all kept', { skip }, async () => {
  const earn = (userId) =>
    MemberLevel.updateOne({ guildId: GUILD, userId }, { $inc: { xp: 7 } }, { upsert: true })
  for (const hasRecord of [true, false]) {
    await MemberLevel.deleteMany()
    if (hasRecord) await give(ANN, 0)
    const all = Array.from({ length: 10 }, () => [change(ANN, 'add', 'xp', 10), earn(ANN)]).flat()
    await Promise.all(all)
    assert.equal(await xpOf(ANN), 170)
    assert.equal(await MemberLevel.countDocuments(), 1)
  }
})

test('a message that arrives during a level change is counted first', { skip }, async () => {
  await give(ANN, 90)
  const { collection } = MemberLevel
  const read = collection.findOne.bind(collection)
  let hasArrived = false
  mock.method(collection, 'findOne', async (...args) => {
    const stored = await read(...args)
    if (!hasArrived) {
      hasArrived = true
      await collection.updateOne({ userId: ANN }, { $inc: { xp: 20 } })
    }
    return stored
  })
  // The message reaches level 1, so one more level is level 2. Without it, this would be 100
  assert.deepEqual((await change(ANN, 'add', 'levels', 1)).body, { xp: 255, level: 2 })
  assert.equal(await xpOf(ANN), 255)
})

test('a reset deletes the XP of that member only', { skip }, async () => {
  await give(ANN, 300)
  await give(NEW, 200)
  await give(ANN, 500, { guildId: OTHER_GUILD })
  assert.deepEqual(await reset(ANN), { status: 200, body: { xp: 0, level: 0 } })
  assert.deepEqual([await xpOf(ANN), await xpOf(NEW)], [null, 200])
  assert.equal(await MemberLevel.countDocuments({ guildId: OTHER_GUILD }), 1)
})

test('each change leaves a job for the bot, which says whether XP went down', { skip }, async () => {
  const start = Date.now()
  await give(ANN, 300)
  await change(ANN, 'add', 'xp', 10)
  await change(ANN, 'set', 'levels', 1)
  await change(ANN, 'set', 'levels', 1)
  await change(ANN, 'remove', 'xp', 10)
  await reset(ANN)
  const stored = await jobs()
  assert.deepEqual(
    stored.map(({ data }) => data),
    [false, true, false, true, true].map((wasLowered) => ({ userId: ANN, wasLowered }))
  )
  for (const { type, guildId, status, attempts, runAt } of stored) {
    assert.deepEqual([type, guildId, status, attempts], ['leveling-rewards', GUILD, 'pending', 0])
    assert.ok(runAt.getTime() >= start && runAt.getTime() <= Date.now())
  }
})

test('XP is saved with a warning when the job cannot be stored', { skip }, async () => {
  mock.method(ScheduledJob, 'create', async () => {
    throw new Error('down')
  })
  const warning = "XP was saved, but the reward roles weren't updated."
  assert.deepEqual(await change(ANN, 'add', 'xp', 100), { status: 200, body: { xp: 100, level: 1, warning } })
  assert.equal(await xpOf(ANN), 100)
  assert.deepEqual(await reset(ANN), { status: 200, body: { xp: 0, level: 0, warning } })
})

test('bots and people who are not in the server are refused', { skip }, async () => {
  await give(GONE, 300, { inGuild: false })
  for (const act of [(id) => change(id, 'add', 'xp', 5), reset]) {
    assert.deepEqual(await act(BOT), { status: 400, body: { error: "Bots can't earn XP." } })
    assert.deepEqual(await act(GONE), { status: 400, body: { error: NOT_HERE } })
  }
  assert.deepEqual([await xpOf(GONE), await xpOf(BOT), await jobs()], [300, null, []])
})

test('values that are not valid are refused before anything is saved', { skip }, async () => {
  const valid = { operation: 'add', unit: 'xp', amount: 5 }
  const bodies = [
    undefined,
    null,
    'x',
    {},
    { action: 'constructor', userId: ANN },
    { action: ['reset'], userId: ANN },
    ...['', 'search', '../1', 1001, null, [ANN], { $ne: null }].flatMap((userId) => [
      { action: 'reset', userId },
      { action: 'change', userId, change: valid },
    ]),
    ...[
      undefined,
      null,
      [],
      { ...valid, operation: 'multiply' },
      { ...valid, operation: ['add'] },
      { ...valid, operation: 'constructor' },
      { ...valid, unit: 'level' },
      { ...valid, unit: ['xp'] },
      { ...valid, unit: undefined },
      ...[0, -5, 1.5, '5', null, [5], { $gt: 0 }, 1_000_000_001].map((amount) => ({ ...valid, amount })),
      { operation: 'set', unit: 'xp', amount: -1 },
      { operation: 'add', unit: 'levels', amount: 839 },
      { operation: 'remove', unit: 'levels', amount: 0 },
      { operation: 'set', unit: 'levels', amount: 839 },
    ].map((value) => ({ action: 'change', userId: ANN, change: value })),
  ]
  await give(ANN, 300)
  for (const body of bodies) {
    const response = await post(body)
    assert.equal(response.status, 400, JSON.stringify(body))
    assert.ok(response.body.error)
  }
  for (const query of [
    ...['0', '-1', '1.5', 'x', '', ['1', '2'], '99999999999'].map((page) => ({ page })),
    ...['', '  ', 'x'.repeat(101), ['a', 'b'], { $ne: '' }].map((search) => ({ search })),
  ]) {
    assert.equal((await get(query)).status, 400, JSON.stringify(query))
  }
  assert.deepEqual([await xpOf(ANN), await jobs()], [300, []])
})

test('nothing is shown or changed while leveling is off', { skip }, async () => {
  await turnOn({ enabled: false })
  await give(ANN, 300)
  for (const response of [
    await get(),
    await get({ search: 'an' }),
    await change(ANN, 'add', 'xp', 5),
    await reset(ANN),
  ]) {
    assert.deepEqual(response, { status: 409, body: { error: OFF } })
  }
  assert.equal(await xpOf(ANN), 300)
})

test('only people who can manage the server see or change XP', { skip }, async () => {
  await give(ANN, 300)
  const body = { action: 'reset', userId: ANN }
  for (const method of ['GET', 'POST']) {
    const status = async (options) => (await request({ method, body, ...options })).status
    assert.equal(await status({ token: null }), 401)
    assert.equal(await status({ token: 'member' }), 403)
    assert.equal(await status({ guildId: OTHER_GUILD }), 404)
    assert.equal(await status({ guildId: '' }), 400)
  }
  assert.equal(await xpOf(ANN), 300)
  assert.equal((await request({ token: 'admin' })).status, 200)
  for (const method of ['PUT', 'DELETE']) assert.equal((await request({ method })).status, 405)
})

test('nothing changes while Discord does not answer', { skip }, async () => {
  await give(ANN, 300)
  for (discordStatus of [429, 500, 403]) {
    for (const response of [
      await change(ANN, 'add', 'xp', 5),
      await reset(ANN),
      await get({ search: 'an' }),
    ]) {
      assert.deepEqual(response, { status: 502, body: { error: NO_DISCORD } })
    }
  }
  assert.deepEqual([await xpOf(ANN), await jobs()], [300, []])
})

test('a database that is down is reported', { skip }, async () => {
  mock.method(MemberLevel, 'findOne', () => {
    throw new mongoose.mongo.MongoNetworkError('down')
  })
  assert.deepEqual(await change(ANN, 'add', 'xp', 5), { status: 503, body: { error: UNAVAILABLE } })
})
