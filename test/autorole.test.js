import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import SavedMemberRoles from '../models/SavedMemberRoles.js'
import getRoles from '../api/guilds/[guildId]/roles.js'
import saveSettings from '../api/guilds/[guildId]/settings.js'

const GUILD = '100'
const role = (id, position, extra) => ({ id, name: `role ${id}`, position, permissions: '0', ...extra })
const CANNOT_GIVE = "I can't give out that role. Move my role above it, or pick another."
const TOO_HIGH = 'You can only pick roles below your own highest role.'

let stored
let discord
let deletedFor

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  process.env.BOT_TOKEN = 'bot-token'
  stored = { guildId: GUILD }
  deletedFor = []
  mock.method(mongoose, 'connect', async () => mongoose)
  mock.method(GuildCache, 'findOne', async () => null)
  mock.method(GuildCache, 'findOneAndUpdate', async () => null)
  mock.method(GuildSettings, 'findOne', async () => new GuildSettings(stored))
  mock.method(GuildSettings, 'findOneAndUpdate', async (filter, { $set }) => {
    const doc = new GuildSettings(stored)
    doc.set($set)
    await doc.validate()
    stored = doc.toObject()
    return doc
  })
  mock.method(SavedMemberRoles, 'deleteMany', async ({ guildId }) => deletedFor.push(guildId))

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
        role('3', 3),
        role('4', 4, { managed: true }),
        role('6', 6),
        role('7', 1),
        role('8', 1),
        role('9', 1),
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
  // The user cookie can be forged, so it claims to be the owner here and must not help
  const cookies = { discord_token: 'token', discord_user: JSON.stringify({ id: 'owner' }) }
  await handler({ method, headers: {}, cookies, query: { guildId: GUILD }, body }, res)
  return result
}
const save = (autorole, rest) => request(saveSettings, 'POST', { ...rest, autorole })
const refusal = async (autorole) => {
  const before = structuredClone(stored)
  const { status, body } = await save(autorole)
  assert.deepEqual(stored, before, 'nothing is saved')
  return [status, body.error]
}

test('every autorole field is saved', async () => {
  const autorole = {
    enabled: true,
    roleIds: ['1', '2'],
    botRoleIds: ['3'],
    delayMinutes: 10080,
    restoreEnabled: true,
  }
  const { status, body } = await save(autorole)
  assert.equal(status, 200)
  assert.deepEqual(body.settings.autorole, autorole)
  assert.deepEqual(stored.autorole, autorole)
  assert.deepEqual(deletedFor, [])
})

test('one field can be saved without the others', async () => {
  stored.autorole = { enabled: true, roleIds: ['1'] }
  await save({ delayMinutes: 5 })
  assert.deepEqual(
    [stored.autorole.enabled, stored.autorole.roleIds, stored.autorole.delayMinutes],
    [true, ['1'], 5]
  )
})

test('values the bot would not accept are refused', async () => {
  for (const delayMinutes of [-1, 10081, 1.5, '5', null, '']) {
    const [status, error] = await refusal({ delayMinutes })
    assert.equal(status, 400)
    assert.match(error, /delay/)
  }
  for (const bad of [{ enabled: 'yes' }, { restoreEnabled: 1 }, { roleIds: '1' }, { botRoleIds: null }]) {
    assert.equal((await refusal(bad))[0], 400)
  }
})

test('roles the bot cannot give out are refused', async () => {
  for (const id of ['4', '10', '11', GUILD, '999', { $ne: '1' }]) {
    assert.deepEqual(await refusal({ roleIds: [id] }), [400, CANNOT_GIVE])
    assert.deepEqual(await refusal({ botRoleIds: [id] }), [400, CANNOT_GIVE])
  }
})

test('roles at or above the highest role of the user are refused, except for the owner', async () => {
  assert.deepEqual(await refusal({ roleIds: ['6'] }), [400, TOO_HIGH])
  discord[`Bot bot-token /guilds/${GUILD}`].owner_id = 'admin'
  assert.equal((await save({ roleIds: ['6'] })).status, 200)
})

test('at most 5 different roles fit', async () => {
  const [status, error] = await refusal({ roleIds: ['1', '2', '3', '7', '8', '9'] })
  assert.deepEqual([status, error], [400, 'You can have up to 5 roles here. Remove one first.'])
  await save({ roleIds: ['1', '1', '2'] })
  assert.deepEqual(stored.autorole.roleIds, ['1', '2'])
})

test('turning it on needs a role, but removing the last role later does not block saving', async () => {
  assert.deepEqual(await refusal({ enabled: true }), [400, 'Add a role before turning this on.'])
  stored.autorole = { enabled: true, roleIds: ['1'] }
  assert.equal((await save({ enabled: true, roleIds: [] })).status, 200)
})

test('roles that were already set do not stop a lower admin from saving other settings', async () => {
  stored.autorole = { enabled: true, roleIds: ['6', '999'] }
  const response = await save({ enabled: true, roleIds: ['6', '999'] }, { prefix: '?' })
  assert.equal(response.status, 200)
  assert.equal(stored.prefix, '?')
})

test('new roles are refused while Discord cannot confirm them', async () => {
  delete discord[`Bot bot-token /guilds/${GUILD}`]
  assert.equal((await refusal({ roleIds: ['1'] }))[0], 502)
  assert.equal((await save({ delayMinutes: 5 })).status, 200)
})

test('turning restoring off deletes the saved roles of this server only', async () => {
  await save({ restoreEnabled: false })
  assert.deepEqual(deletedFor, [GUILD])
})

test('a save that leaves restoring out keeps the saved roles', async () => {
  stored.autorole = { restoreEnabled: true }
  await save({ delayMinutes: 5 })
  assert.equal(stored.autorole.restoreEnabled, true)
  assert.deepEqual(deletedFor, [])
})

test('the role list says what the bot can give out and what the user can pick', async () => {
  const { status, body } = await request(getRoles, 'GET')
  assert.equal(status, 200)
  assert.equal(body.warning, undefined)
  const summary = body.roles.map(({ id, botCanGive, userCanPick }) => [id, botCanGive, userCanPick])
  assert.deepEqual(summary.slice(0, 5), [
    ['11', false, false],
    ['10', false, false],
    ['6', true, false],
    ['4', false, true],
    ['3', true, true],
  ])
  assert.ok(!body.roles.some(({ id }) => id === GUILD), '@everyone is left out')
})

test("the role list waits when a leaderboard page just used up Discord's member lookups", async () => {
  const answer = fetch
  let refusals = 3
  mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/members/') && refusals-- > 0) {
      // Seconds in version 10, and milliseconds without a version
      const retryAfter = url.includes('/v10/') ? 0.01 : 10
      return Response.json({ code: 0, retry_after: retryAfter }, { status: 429 })
    }
    return answer(url, options)
  })
  const { body } = await request(getRoles, 'GET')
  assert.equal(body.warning, undefined)
  assert.equal(body.roles.length, 10)
})

test('the role list warns when the bot has no Manage Roles permission or is not in the server', async () => {
  discord[`Bot bot-token /guilds/${GUILD}/members/bot`].roles = ['3']
  assert.match((await request(getRoles, 'GET')).body.warning, /Manage Roles/)
  delete discord[`Bot bot-token /guilds/${GUILD}`]
  const { status, body } = await request(getRoles, 'GET')
  assert.deepEqual([status, body.roles], [200, []])
  assert.ok(body.warning)
})

test('the role list explains that the bot role is too low when there is nothing to give out', async () => {
  const bot = discord[`Bot bot-token /guilds/${GUILD}`].roles.find(({ id }) => id === '10')
  bot.position = 0
  const { body } = await request(getRoles, 'GET')
  assert.ok(body.roles.every(({ botCanGive }) => !botCanGive))
  assert.match(body.warning, /move the bot's role above/)
})

test('the role list explains that the role of the user is too low when they cannot pick any', async () => {
  discord[`Bot bot-token /guilds/${GUILD}/members/admin`].roles = []
  const { body } = await request(getRoles, 'GET')
  assert.ok(body.roles.some(({ botCanGive }) => botCanGive))
  assert.match(body.warning, /below your own highest role/)
})
