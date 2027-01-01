import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { GUILD, fakeSettings } from './helpers/fakeSettings.js'
import { requestGuilds } from './helpers/requestGuilds.js'
import { previewBirthday } from '../src/utils/birthdayPreview.js'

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

let fakes
beforeEach(() => {
  fakes = fakeSettings()
})

const cookies = { discord_token: 'token' }
const save = (birthday, rest) =>
  requestGuilds('POST', `/${GUILD}/settings`, { cookies, body: { ...rest, birthday } })
const refusal = async (birthday, rest) => {
  const before = structuredClone(fakes.stored)
  const { status, body } = await save(birthday, rest)
  assert.deepEqual(fakes.stored, before, `nothing is saved for ${JSON.stringify(birthday)}`)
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
    fakes.stored = { guildId: GUILD, birthday: before }
    const { status, body } = await save({ [field]: value })
    assert.equal(status, 200, field)
    assert.deepEqual(body.settings.birthday, { ...before, [field]: value })
    assert.deepEqual(fakes.stored.birthday, { ...before, [field]: value })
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
  assert.equal(fakes.stored.birthday.message, 'x'.repeat(1000))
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

test('turning birthdays on needs a channel that is still in the server', async t => {
  const answer = (status, body) =>
    t.mock.method(globalThis, 'fetch', async (url, options) =>
      url.endsWith('/channels/500')
        ? Response.json(body, { status })
        : discordFetch(url, options)
    )
  const discordFetch = globalThis.fetch
  fakes.stored.birthday = { channelId: '500' }
  answer(404, { code: 10003 })
  assert.deepEqual(await refusal({ enabled: true }), [400, NO_CHANNEL])
  answer(200, { guild_id: '999' })
  assert.deepEqual(await refusal({ enabled: true }), [400, NO_CHANNEL])
  answer(200, { guild_id: GUILD })
  assert.equal((await save({ enabled: true })).status, 200)
  answer(404, { code: 10003 })
  assert.equal((await save({ hour: 5 })).status, 200, 'other fields can still be saved')
  assert.equal((await save({ enabled: false })).status, 200)
  answer(500, {})
  assert.equal((await save({ enabled: true })).status, 200, 'an outage does not block the save')
})

test('the role must be below the bot and the user', async () => {
  for (const roleId of ['4', '10', '11', GUILD, '999']) {
    assert.deepEqual(await refusal({ roleId }), [400, CANNOT_GIVE])
  }
  assert.deepEqual(await refusal({ roleId: '6' }), [400, TOO_HIGH])
  fakes.discord[`Bot bot-token /guilds/${GUILD}`].owner_id = 'admin'
  assert.equal((await save({ roleId: '6' })).status, 200)
})

test('a stored role is not checked again, and Discord is only needed for a new one', async () => {
  fakes.stored.birthday = { roleId: '999' }
  delete fakes.discord[`Bot bot-token /guilds/${GUILD}`]
  assert.equal((await save({ roleId: '999', hour: 5 })).status, 200)
  assert.equal((await refusal({ roleId: '1' }))[0], 502)
  assert.equal((await save({ roleId: null })).status, 200)
  assert.equal(fakes.stored.birthday.roleId, null)
})

test('other sections are saved whatever is stored for birthdays, and unknown fields are not', async () => {
  fakes.stored.birthday = { enabled: true, channelId: null }
  assert.equal((await save({}, { prefix: '?' })).status, 200)
  assert.equal((await save({ hour: 5, month: 6 }, { lastBirthdayPost: '2099-01-01' })).status, 200)
  assert.deepEqual(fakes.stored.birthday, { enabled: true, channelId: null, hour: 5 })
  assert.equal(fakes.stored.lastBirthdayPost, undefined)
})

test('users who cannot manage the server are refused', async () => {
  fakes.discord['Bearer token /users/@me/guilds'][0].permissions = '0'
  assert.equal((await refusal({ hour: 5 }))[0], 403)
})

test('the preview fills in names, ages and the server, and adds missing names', () => {
  const preview = (message, showAge = true) => previewBirthday({ message, showAge }, '{users} Club')
  assert.equal(preview('Hi {users} of {guild}!'), 'Hi @Alex (25) and @Sam of {users} Club!')
  assert.equal(preview('Party', false), 'Party\n@Alex and @Sam')
})
