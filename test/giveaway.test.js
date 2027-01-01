import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import GuildSettings from '../models/GuildSettings.js'
import { GUILD, fakeSettings } from './helpers/fakeSettings.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const DEFAULTS = { hostRoleIds: [], dmWinners: false }
const NOT_VALID = 'The giveaway settings are not valid.'
const TOO_MANY = 'You can have up to 25 host roles. Remove one first.'
const ids = (count) => Array.from({ length: count }, (_, i) => String(i + 1))

let fakes
beforeEach(() => {
  fakes = fakeSettings()
})

const cookies = { discord_token: 'token' }
const save = (giveaway, rest) =>
  requestGuilds('POST', `/${GUILD}/settings`, { cookies, body: { ...rest, giveaway } })
const refusal = async (giveaway) => {
  const before = structuredClone(fakes.stored)
  const { status, body } = await save(giveaway, { prefix: '?' })
  assert.deepEqual(fakes.stored, before, `nothing is saved for ${JSON.stringify(giveaway)}`)
  return [status, body.error]
}

test('a server that never set up giveaways gets the defaults', async () => {
  const { status, body } = await requestGuilds('GET', `/${GUILD}`, { cookies })
  assert.equal(status, 200)
  assert.deepEqual(body.settings.giveaway, DEFAULTS)
})

test('each giveaway field is saved on its own and leaves the other alone', async () => {
  for (const [field, value] of Object.entries({ hostRoleIds: ['1', '11'], dmWinners: true })) {
    fakes.stored = { guildId: GUILD, giveaway: DEFAULTS }
    const { status, body } = await save({ [field]: value })
    assert.equal(status, 200, field)
    assert.deepEqual(body.settings.giveaway, { ...DEFAULTS, [field]: value })
    assert.deepEqual(fakes.stored.giveaway, { ...DEFAULTS, [field]: value })
  }
})

test('up to 25 host roles fit, and a role counts once', async () => {
  assert.equal((await save({ hostRoleIds: [...ids(25), '1'] })).status, 200)
  assert.deepEqual(fakes.stored.giveaway.hostRoleIds, ids(25))
  assert.deepEqual(await refusal({ hostRoleIds: ids(26) }), [400, TOO_MANY])
  assert.equal((await save({ hostRoleIds: [] })).status, 200)
  assert.deepEqual(fakes.stored.giveaway.hostRoleIds, [])
})

test('giveaway settings of the wrong type are refused', async () => {
  for (const giveaway of [
    ...[null, 'on', 0, true, [], [{ dmWinners: true }]],
    ...[null, '1', {}, { $ne: null }, [1], [''], ['admin'], [{ $ne: null }], [['1']]].map(
      (hostRoleIds) => ({ hostRoleIds })
    ),
    ...['yes', 1, null, [true]].map((dmWinners) => ({ dmWinners })),
  ]) {
    assert.deepEqual(await refusal(giveaway), [400, NOT_VALID], JSON.stringify(giveaway))
  }
})

test('a save reads the stored settings once, whatever it changes', async () => {
  const body = { autorole: { delayMinutes: 5 }, leveling: { xpMin: 5 }, birthday: { hour: 5 } }
  const { status } = await save({ dmWinners: true }, body)
  assert.equal(status, 200)
  assert.equal(GuildSettings.collection.findOne.mock.callCount(), 1)
})

test('users who cannot manage the server cannot change giveaway settings', async () => {
  fakes.discord['Bearer token /users/@me/guilds'][0].permissions = '0'
  assert.equal((await refusal({ dmWinners: true }))[0], 403)
})
