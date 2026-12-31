import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import { requestGuilds } from './helpers/requestGuilds.js'
import { previewBirthday } from '../src/utils/birthdayPreview.js'

const GUILD = '100'
const role = (id, position, extra) => ({ id, name: `role ${id}`, position, permissions: '0', ...extra })
const CANNOT_GIVE = "I can't give out that role. Move my role above it, or pick another."
const TOO_HIGH = 'You can only pick roles below your own highest role.'
const NO_CHANNEL = 'Pick a channel before turning this on.'
const DEFAULTS = {
  enabled: false,
  channelId: null,
  message: 'Happy birthday {users}!',
  hour: 9,
  timezone: 'America/New_York',
  roleId: null,
  showAge: true,
}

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
    for (const [path, value] of Object.entries($set)) {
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

const cookies = { discord_token: 'token' }
const save = (birthday, rest) =>
  requestGuilds('POST', `/${GUILD}/settings`, { cookies, body: { ...rest, birthday } })
const refusal = async (birthday, rest) => {
  const before = structuredClone(stored)
  const { status, body } = await save(birthday, rest)
  assert.deepEqual(stored, before, `nothing is saved for ${JSON.stringify(birthday)}`)
  return [status, body.error]
}

test('a server that never set up birthdays gets the defaults, with birthdays off', async () => {
  const { status, body } = await requestGuilds('GET', `/${GUILD}`, { cookies })
  assert.equal(status, 200)
  assert.deepEqual(body.settings.birthday, DEFAULTS)
})

test('each birthday field is saved on its own and leaves the others alone', async () => {
  const values = {
    enabled: true,
    channelId: '501',
    message: 'Hooray {users}',
    hour: 0,
    timezone: 'Europe/Paris',
    roleId: '1',
    showAge: false,
  }
  for (const [field, value] of Object.entries(values)) {
    const before = { ...DEFAULTS, channelId: '500' }
    stored = { guildId: GUILD, birthday: before }
    const { status, body } = await save({ [field]: value })
    assert.equal(status, 200, field)
    assert.deepEqual(body.settings.birthday, { ...before, [field]: value })
    assert.deepEqual(stored.birthday, { ...before, [field]: value })
  }
})

test('values exactly at each limit are accepted', async () => {
  for (const birthday of [
    { hour: 0 },
    { hour: 23 },
    { message: 'x'.repeat(1000) },
    { timezone: 'UTC' },
    { timezone: 'Asia/Kolkata' },
  ]) {
    assert.equal((await save(birthday)).status, 200, JSON.stringify(birthday))
  }
  await save({ message: `  ${'x'.repeat(1000)}\n` })
  assert.equal(stored.birthday.message, 'x'.repeat(1000))
})

test('values outside the limits or of the wrong type are refused', async () => {
  const bad = {
    enabled: ['yes', 1, null],
    channelId: ['', 'general', 500, { $ne: null }, ['500']],
    message: ['', '   \n', 'x'.repeat(1001), null, 5, ['hi']],
    hour: [-1, 24, 9.5, '9', '', null, [9]],
    timezone: ['', 'Mars/Olympus', '+05:00', 'New York', null, 5, ['UTC']],
    roleId: ['', 'admin', 1, { $ne: null }, ['1']],
    showAge: ['yes', 0, null],
  }
  for (const [field, values] of Object.entries(bad)) {
    for (const value of values) {
      const [status, error] = await refusal({ [field]: value }, { prefix: '?' })
      assert.equal(status, 400, `${field}: ${JSON.stringify(value)}`)
      assert.ok(error)
    }
  }
  for (const birthday of [null, 'on', 0, true, [], [{ enabled: true }]]) {
    assert.equal((await refusal(birthday, { prefix: '?' }))[0], 400, JSON.stringify(birthday))
  }
})

test('turning birthdays on needs a channel, sent now or stored before', async () => {
  assert.deepEqual(await refusal({ enabled: true }), [400, NO_CHANNEL])
  assert.equal((await save({ enabled: true, channelId: '500' })).status, 200)
  assert.deepEqual(await refusal({ channelId: null }), [400, NO_CHANNEL])
  assert.equal((await save({ enabled: false, channelId: null })).status, 200)
})

test('the role must be below the bot and the user', async () => {
  for (const roleId of ['4', '10', '11', GUILD, '999']) {
    assert.deepEqual(await refusal({ roleId }), [400, CANNOT_GIVE])
  }
  assert.deepEqual(await refusal({ roleId: '6' }), [400, TOO_HIGH])
  discord[`Bot bot-token /guilds/${GUILD}`].owner_id = 'admin'
  assert.equal((await save({ roleId: '6' })).status, 200)
})

test('a stored role is not checked again, and Discord is only needed for a new one', async () => {
  stored.birthday = { roleId: '999' }
  delete discord[`Bot bot-token /guilds/${GUILD}`]
  assert.equal((await save({ roleId: '999', hour: 5 })).status, 200)
  assert.equal((await refusal({ roleId: '1' }))[0], 502)
  assert.equal((await save({ roleId: null })).status, 200)
  assert.equal(stored.birthday.roleId, null)
})

test('other sections are saved whatever is stored for birthdays, and unknown fields are not', async () => {
  stored.birthday = { enabled: true, channelId: null }
  assert.equal((await save({}, { prefix: '?' })).status, 200)
  assert.equal((await save({ hour: 5, month: 6 }, { lastBirthdayPost: '2099-01-01' })).status, 200)
  assert.deepEqual(stored.birthday, { enabled: true, channelId: null, hour: 5 })
  assert.equal(stored.lastBirthdayPost, undefined)
})

test('users who cannot manage the server are refused', async () => {
  discord['Bearer token /users/@me/guilds'][0].permissions = '0'
  assert.equal((await refusal({ hour: 5 }))[0], 403)
})

test('the preview fills in names, ages and the server, and adds missing names', () => {
  const preview = (message, showAge = true) => previewBirthday({ message, showAge }, '{users} Club')
  assert.equal(preview('Hi {users} of {guild}!'), 'Hi @Alex (25) and @Sam of {users} Club!')
  assert.equal(preview('Party', false), 'Party\n@Alex and @Sam')
})
