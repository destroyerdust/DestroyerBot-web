import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import getGuild from '../api/guilds/[guildId]/index.js'
import saveSettings from '../api/guilds/[guildId]/settings.js'
import { changedFields } from '../src/utils/changedFields.js'

const { BSON } = mongoose.mongo
const GUILD = '100'
const role = (id, position, extra) => ({ id, name: `role ${id}`, position, permissions: '0', ...extra })
const CANNOT_GIVE = "I can't give out that role. Move my role above it, or pick another."
const TOO_HIGH = 'You can only pick roles below your own highest role.'
const DEFAULTS = {
  enabled: false,
  xpMin: 15,
  xpMax: 25,
  cooldownSeconds: 60,
  announceMode: 'current',
  announceChannelId: null,
  message: '{user} reached level {level}!',
  excludedChannelIds: [],
  excludedRoleIds: [],
  rewards: [],
  rewardMode: 'keepAll',
  maxLevel: 500,
}

const toStored = (value) => BSON.deserialize(BSON.serialize({ value })).value

let stored
let discord

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  process.env.BOT_TOKEN = 'bot-token'
  stored = { guildId: GUILD }
  mock.method(mongoose, 'connect', async () => mongoose)
  mock.method(GuildCache, 'findOne', async () => null)
  mock.method(GuildCache, 'findOneAndUpdate', async () => null)
  mock.method(GuildSettings.collection, 'findOne', async () => structuredClone(stored))
  mock.method(GuildSettings.collection, 'findOneAndUpdate', async (filter, { $set }) => {
    for (const [path, value] of Object.entries(toStored($set))) {
      const [section, field] = path.split('.')
      if (field) stored[section] = { ...stored[section], [field]: value }
      else stored[section] = value
    }
    return structuredClone(stored)
  })

  discord = {
    'Bearer token /users/@me/guilds': [{ id: GUILD, name: 'Server', permissions: '32' }],
    'Bearer token /users/@me': { id: 'admin' },
    'Bot bot-token /users/@me': { id: 'bot' },
    [`Bot bot-token /guilds/${GUILD}`]: {
      owner_id: 'owner',
      roles: [
        role(GUILD, 0),
        role('1', 1),
        role('2', 2),
        role('4', 4, { managed: true }),
        role('6', 6),
        role('10', 10, { permissions: String(1 << 28) }),
        role('11', 11),
      ],
    },
    [`Bot bot-token /guilds/${GUILD}/members/admin`]: { roles: ['6'] },
    [`Bot bot-token /guilds/${GUILD}/members/bot`]: { roles: ['10'] },
  }
  mock.method(globalThis, 'fetch', async (url, { headers }) => {
    const key = `${headers.Authorization} ${url.replace(/^https:\/\/discord\.com\/api(\/v10)?/, '')}`
    return Response.json(discord[key] ?? {}, { status: discord[key] ? 200 : 403 })
  })
})

async function request(handler, method, body) {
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
  const cookies = { discord_token: 'token' }
  await handler({ method, headers: {}, cookies, query: { guildId: GUILD }, body }, res)
  return result
}
const save = (leveling, rest) => request(saveSettings, 'POST', { ...rest, leveling })
const refusal = async (leveling, rest) => {
  const before = structuredClone(stored)
  const { status, body } = await save(leveling, rest)
  assert.deepEqual(stored, before, `nothing is saved for ${JSON.stringify(leveling)}`)
  return [status, body.error]
}
const ids = (count, first = 1000) => Array.from({ length: count }, (_, i) => String(first + i))
const rewards = (count, roleId = '1') =>
  Array.from({ length: count }, (_, i) => ({ level: i + 1, roleId }))

test('a server that never set up leveling gets the defaults, with leveling off', async () => {
  const { status, body } = await request(getGuild, 'GET')
  assert.equal(status, 200)
  assert.deepEqual(body.settings.leveling, DEFAULTS)
})

test('each leveling field is saved on its own and leaves the others alone', async () => {
  const values = {
    enabled: true,
    xpMin: 5,
    xpMax: 40,
    cooldownSeconds: 30,
    announceMode: 'off',
    announceChannelId: '500',
    message: 'GG {user}',
    excludedChannelIds: ['501', '502'],
    excludedRoleIds: ['11', '1'],
    rewards: [{ level: 5, roleId: '1' }],
    rewardMode: 'highestOnly',
    maxLevel: 30,
  }
  for (const [field, value] of Object.entries(values)) {
    stored = { guildId: GUILD, leveling: structuredClone(DEFAULTS) }
    const { status, body } = await save({ [field]: value })
    assert.equal(status, 200, field)
    assert.deepEqual(body.settings.leveling, { ...DEFAULTS, [field]: value })
    assert.deepEqual(stored.leveling, { ...DEFAULTS, [field]: value })
  }
})

test('values exactly at each limit are accepted', async () => {
  for (const leveling of [
    { xpMin: 1, xpMax: 1 },
    { xpMin: 1000, xpMax: 1000 },
    { cooldownSeconds: 0 },
    { cooldownSeconds: 3600 },
    { maxLevel: 1 },
    { maxLevel: 838 },
    { message: 'x' },
    { message: 'x'.repeat(2000) },
    { excludedChannelIds: ids(25), excludedRoleIds: ids(25) },
    { rewards: rewards(25) },
    { rewards: [{ level: 500, roleId: '1' }] },
    { announceMode: 'fixed', announceChannelId: '500' },
  ]) {
    stored = { guildId: GUILD }
    assert.equal((await save(leveling)).status, 200, JSON.stringify(leveling))
    for (const [field, value] of Object.entries(leveling)) {
      assert.deepEqual(stored.leveling[field], value)
    }
  }
})

test('values outside the limits or of the wrong type are refused', async () => {
  const wrongLists = ['1', null, {}, [1], [null], [['1']], [{ $ne: '1' }], [''], ['abc'], ids(26)]
  const bad = {
    enabled: ['yes', 1, null],
    xpMin: [0, 1001, 1.5, '5', '', null, [5]],
    xpMax: [0, 1001, 20.5, '20', '', null, [20]],
    cooldownSeconds: [-1, 3601, 1.5, '5', '', null],
    announceMode: ['dm', '', null, ['off']],
    announceChannelId: ['', 'general', 500, { $ne: null }, ['500']],
    message: ['', '   \n', 'x'.repeat(2001), null, 5, ['hi']],
    excludedChannelIds: wrongLists,
    excludedRoleIds: wrongLists,
    rewards: [
      'x',
      null,
      {},
      [null],
      ['1'],
      [['1']],
      [{}],
      [{ level: 1 }],
      [{ roleId: '1' }],
      [{ level: 0, roleId: '1' }],
      [{ level: 501, roleId: '1' }],
      [{ level: 1.5, roleId: '1' }],
      [{ level: '5', roleId: '1' }],
      [{ level: 1, roleId: 1 }],
      [{ level: 1, roleId: '' }],
      [{ level: 1, roleId: { $ne: '1' } }],
      rewards(26),
      [
        { level: 5, roleId: '1' },
        { level: 5, roleId: '2' },
      ],
    ],
    rewardMode: ['all', '', null],
    maxLevel: [0, 839, 1.5, '5', '', null, [5]],
  }
  for (const [field, values] of Object.entries(bad)) {
    for (const value of values) {
      const [status, error] = await refusal({ [field]: value })
      assert.equal(status, 400, `${field}: ${JSON.stringify(value)}`)
      assert.ok(error)
    }
  }
})

test('leveling that is not an object is refused', async () => {
  for (const leveling of [null, 'on', '', 0, 5, true, false, [], [{ enabled: true }]]) {
    assert.equal((await refusal(leveling, { prefix: '?' }))[0], 400, JSON.stringify(leveling))
  }
})

test('the minimum XP is compared with the stored maximum, and the other way round', async () => {
  const error = "Minimum XP can't be higher than maximum XP."
  assert.deepEqual(await refusal({ xpMin: 26 }), [400, error])
  assert.deepEqual(await refusal({ xpMax: 14 }), [400, error])
  assert.deepEqual(await refusal({ xpMin: 50, xpMax: 49 }), [400, error])
  assert.equal((await save({ xpMin: 25 })).status, 200)
})

test('the fixed mode needs a channel, sent now or stored before', async () => {
  assert.equal((await refusal({ announceMode: 'fixed' }))[0], 400)
  stored.leveling = { announceChannelId: '500' }
  assert.equal((await save({ announceMode: 'fixed' })).status, 200)
  assert.equal((await refusal({ announceChannelId: null }))[0], 400)
  assert.equal((await save({ announceMode: 'current', announceChannelId: null })).status, 200)
})

test('the level-up message is stored without spaces around it, which do not count', async () => {
  await save({ message: `  ${'x'.repeat(2000)}\n` })
  assert.equal(stored.leveling.message, 'x'.repeat(2000))
})

test('repeated exclusions are stored once and count once', async () => {
  await save({ excludedChannelIds: [...ids(25), '1000'], excludedRoleIds: ['1', '2', '1'] })
  assert.deepEqual(stored.leveling.excludedChannelIds, ids(25))
  assert.deepEqual(stored.leveling.excludedRoleIds, ['1', '2'])
})

test('only known leveling fields, and only the level and role of a reward, are stored', async () => {
  const reward = { level: 5, roleId: '1', _id: 'x', admin: true, $set: { a: 1 } }
  const { status } = await save({ rewards: [reward], level: 5, 'xpMin.$gt': 1 })
  assert.equal(status, 200)
  assert.deepEqual(stored.leveling, { rewards: [{ level: 5, roleId: '1' }] })
})

test('reward roles the bot cannot give out are refused, before the rank of the user is checked', async () => {
  for (const id of ['4', '10', '11', GUILD, '999']) {
    assert.deepEqual(await refusal({ rewards: [{ level: 5, roleId: id }] }), [400, CANNOT_GIVE])
  }
})

test('reward roles at or above the highest role of the user are refused, except for the owner', async () => {
  const leveling = { rewards: [{ level: 5, roleId: '6' }] }
  assert.deepEqual(await refusal(leveling), [400, TOO_HIGH])
  discord[`Bot bot-token /guilds/${GUILD}`].owner_id = 'admin'
  assert.equal((await save(leveling)).status, 200)
})

test('excluded roles may be above the bot and the user', async () => {
  await save({ excludedRoleIds: ['11', '4', '999'] })
  assert.deepEqual(stored.leveling.excludedRoleIds, ['11', '4', '999'])
})

test('rewards that did not change are not checked again, even if their role was deleted', async () => {
  const kept = { level: 5, roleId: '999' }
  stored.leveling = { rewards: [kept] }
  const added = [{ level: 10, roleId: '1' }, kept]
  assert.equal((await save({ rewards: added })).status, 200)
  assert.deepEqual(stored.leveling.rewards, added)
  assert.deepEqual(await refusal({ rewards: [kept, { level: 20, roleId: '11' }] }), [
    400,
    CANNOT_GIVE,
  ])
})

test('a role above the user cannot be moved to a level that is easier to reach', async () => {
  stored.leveling = { rewards: [{ level: 50, roleId: '6' }] }
  assert.deepEqual(await refusal({ rewards: [{ level: 1, roleId: '6' }] }), [400, TOO_HIGH])
})

test('new reward roles are refused while Discord cannot confirm them', async () => {
  delete discord[`Bot bot-token /guilds/${GUILD}`]
  assert.equal((await refusal({ rewards: [{ level: 5, roleId: '1' }] }))[0], 502)
  assert.equal((await save({ cooldownSeconds: 5 })).status, 200)
})

test('other sections are saved whatever is stored for leveling', async () => {
  const leveling = {
    announceMode: 'fixed',
    announceChannelId: null,
    xpMin: 30,
    xpMax: 20,
    rewards: [{ level: 5, roleId: '999' }],
  }
  stored.leveling = structuredClone(leveling)
  const body = { prefix: '?', welcome: { message: 'Hi' } }
  assert.equal((await request(saveSettings, 'POST', body)).status, 200)
  assert.equal((await save({}, body)).status, 200)
  assert.deepEqual(stored.leveling, leveling)
  assert.equal((await save({ cooldownSeconds: 5 }, { prefix: '!!' })).status, 200)
  assert.deepEqual(stored.leveling, { ...leveling, cooldownSeconds: 5 })
  assert.deepEqual([stored.prefix, stored.welcome.message], ['!!', 'Hi'])
})

test('a bad autorole or leveling value stops the whole save', async () => {
  assert.equal((await refusal({ xpMin: 0 }, { prefix: '?', autorole: { delayMinutes: 5 } }))[0], 400)
  assert.equal((await refusal({ xpMin: 1 }, { prefix: '?', autorole: { delayMinutes: -1 } }))[0], 400)
})

test('users who cannot manage the server are refused', async () => {
  discord['Bearer token /users/@me/guilds'][0].permissions = '0'
  assert.equal((await refusal({ enabled: true }))[0], 403)
  discord['Bearer token /users/@me/guilds'] = []
  assert.equal((await refusal({ enabled: true }))[0], 404)
})

test('only fields that changed since the last load are sent', () => {
  const saved = {
    ...DEFAULTS,
    excludedRoleIds: ['1', '2'],
    rewards: [
      { level: 5, roleId: '1' },
      { level: 10, roleId: '2' },
    ],
  }
  const page = (changes) => ({ ...structuredClone(saved), ...changes })
  assert.deepEqual(changedFields(saved, page()), {})
  assert.deepEqual(changedFields(saved, page({ enabled: true, xpMin: 5 })), {
    enabled: true,
    xpMin: 5,
  })
  assert.deepEqual(changedFields(saved, page({ excludedRoleIds: [] })), { excludedRoleIds: [] })
  const moved = [
    { level: 5, roleId: '1' },
    { level: 11, roleId: '2' },
  ]
  assert.deepEqual(changedFields(saved, page({ rewards: moved })), { rewards: moved })
})

test('a list with the same entries in another order did not change', () => {
  const saved = { excludedRoleIds: ['1', '2'], rewards: [{ level: 5, roleId: '1' }, { level: 9, roleId: '2' }] }
  const page = { excludedRoleIds: ['2', '1'], rewards: [{ level: 9, roleId: '2' }, { level: 5, roleId: '1' }] }
  assert.deepEqual(changedFields(saved, page), {})
})
