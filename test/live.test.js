import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { GUILD, fakeSettings } from './helpers/fakeSettings.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const NOT_VALID = 'The live alert settings are not valid.'
const NO_MESSAGE = "The message can't be empty."
const LONG_MESSAGE = 'The alert message can be up to 1,000 characters.'
const LIMIT = 'This server already follows 25 streamers. Remove one first.'
const NO_CHANNEL = 'Pick a channel before turning this on.'
const CHANNEL_GONE = 'That channel no longer exists.'
const ROLE_GONE = 'That role no longer exists.'
const NO_DISCORD = 'Could not check the new roles with Discord. Try again later.'
const DEFAULTS = {
  enabled: false,
  channelId: null,
  message: '{streamer} is live on {platform}!',
  roleId: null,
  onEnd: 'edit',
  streamers: [],
}

let fakes
let channels // from channel ID to the server it is in. Discord does not know the others
let brokenPath // the path that Discord does not answer
beforeEach(() => {
  fakes = fakeSettings()
  channels = { 500: GUILD, 501: GUILD, 600: '200' }
  brokenPath = null
  const discordFetch = globalThis.fetch
  mock.method(globalThis, 'fetch', async (url, options) => {
    const [, path, channelId] = url.match(/api(?:\/v10)?(\/(?:channels\/(\w+)|.*))$/)
    if (path === brokenPath) return Response.json({}, { status: 500 })
    if (!channelId) return discordFetch(url, options)
    const guildId = channels[channelId]
    return guildId
      ? Response.json({ id: channelId, guild_id: guildId, type: 0 })
      : Response.json({ code: 10003 }, { status: 404 })
  })
})

const cookies = { discord_token: 'token' }
const save = (live, rest) =>
  requestGuilds('POST', `/${GUILD}/settings`, { cookies, body: { ...rest, live } })
const refusal = async (live, rest) => {
  const before = structuredClone(fakes.stored)
  const { status, body } = await save(live, rest)
  assert.deepEqual(fakes.stored, before, `nothing is saved for ${JSON.stringify(live)}`)
  return [status, body.error]
}
const follow = (name, fields) => ({
  platform: 'twitch',
  name,
  channelId: null,
  message: null,
  roleId: null,
  ...fields,
})

test('a server that never set up live alerts gets the defaults, with alerts off', async () => {
  const { status, body } = await requestGuilds('GET', `/${GUILD}`, { cookies })
  assert.equal(status, 200)
  assert.deepEqual(body.settings.live, DEFAULTS)
})

test('each field is saved on its own and leaves the others alone', async () => {
  const values = {
    enabled: true,
    channelId: '501',
    message: '{streamer} plays {game}',
    roleId: '11',
    onEnd: 'delete',
    streamers: [follow('ann', { channelId: '501', message: 'Ann!', roleId: '1' }), follow('bob')],
  }
  for (const [field, value] of Object.entries(values)) {
    const before = { ...DEFAULTS, channelId: '500' }
    fakes.stored = { guildId: GUILD, live: before }
    const { status, body } = await save({ [field]: value })
    assert.equal(status, 200, field)
    assert.deepEqual(body.settings.live, { ...before, [field]: value })
    assert.deepEqual(fakes.stored.live, { ...before, [field]: value })
  }
})

test('streamers are stored under the name from their link, with only the known fields', async () => {
  const { status } = await save({
    streamers: [
      { platform: 'twitch', name: 'https://www.twitch.tv/Ann?x=1', liveChannelId: '5' },
      { platform: 'kick', name: '@Ann', message: '  Hi \n' },
      { platform: 'youtube', name: 'youtube.com/@Ann/live' },
      { platform: 'youtube', name: 'UCaBcDeFgHiJkLmNoPqRsT-_' },
    ],
  })
  assert.equal(status, 200)
  assert.deepEqual(fakes.stored.live.streamers, [
    follow('ann'),
    follow('ann', { platform: 'kick', message: 'Hi' }),
    follow('@ann', { platform: 'youtube' }),
    follow('UCaBcDeFgHiJkLmNoPqRsT-_', { platform: 'youtube' }),
  ])
})

test('values outside the limits or of the wrong type are refused with the reason', async () => {
  const long = 'x'.repeat(1001)
  const bad = [
    ['enabled', ['yes', 1, null], NOT_VALID],
    ['channelId', ['', 'general', 500, { $ne: null }, ['500']], NOT_VALID],
    ['message', [null, 5, ['hi']], NOT_VALID],
    ['message', ['', ' \n'], NO_MESSAGE],
    ['message', [long], LONG_MESSAGE],
    ['roleId', ['', 'admin', 1, { $ne: null }, ['1']], NOT_VALID],
    ['onEnd', ['', 'keep', null, 1, ['edit']], NOT_VALID],
    ['streamers', [null, 'ann', {}, [null], ['ann'], [[]]], NOT_VALID],
  ]
  for (const [field, values, reason] of bad) {
    for (const value of values) {
      const about = `${field}: ${JSON.stringify(value)}`
      assert.deepEqual(await refusal({ [field]: value }, { prefix: '?' }), [400, reason], about)
    }
  }
  const badStreamer = [
    ['platform', ['myspace', 'constructor', '', null, 5, ['twitch']], NOT_VALID],
    ['name', [null, 5, ['ann'], undefined], NOT_VALID],
    ['channelId', ['', 'general', 500, { $ne: null }], NOT_VALID],
    ['message', [5, ['hi']], NOT_VALID],
    ['message', ['', ' \n'], NO_MESSAGE],
    ['message', [long], LONG_MESSAGE],
    ['roleId', ['', 'admin', 1, { $ne: null }], NOT_VALID],
  ]
  for (const [field, values, reason] of badStreamer) {
    for (const value of values) {
      const streamers = [follow('bob'), { ...follow('ann'), [field]: value }]
      const about = `${field}: ${JSON.stringify(value)}`
      assert.deepEqual(await refusal({ streamers }, { prefix: '?' }), [400, reason], about)
    }
  }
  for (const live of [null, 'on', 0, true, [], [{ enabled: true }]]) {
    const about = JSON.stringify(live)
    assert.deepEqual(await refusal(live, { prefix: '?' }), [400, NOT_VALID], about)
  }
  assert.equal((await save({ message: 'x'.repeat(1000) })).status, 200)
  const streamers = [follow('ann', { message: 'x'.repeat(1000) })]
  assert.equal((await save({ streamers })).status, 200)
})

test('a name that cannot be read is refused', async () => {
  const cases = [
    ['twitch', 'Twitch', 'two words'],
    ['twitch', 'Twitch', 'https://kick.com/ann'],
    ['kick', 'Kick', ''],
    ['youtube', 'YouTube', 'https://www.youtube.com/c/ann'],
  ]
  for (const [platform, label, name] of cases) {
    assert.deepEqual(await refusal({ streamers: [{ platform, name }] }), [
      400,
      `I couldn't find ${name} on ${label}. Check the spelling or paste the link.`,
    ])
  }
})

test('a streamer can be followed once per platform, by name or link', async () => {
  for (const [platform, label, name, other] of [
    ['twitch', 'Twitch', 'ann', 'ann'],
    ['twitch', 'Twitch', 'ann', '@Ann'],
    ['kick', 'Kick', 'ann', 'https://kick.com/Ann'],
    ['youtube', 'YouTube', '@ann', 'https://m.youtube.com/@ANN/videos'],
  ]) {
    const streamers = [
      { platform, name },
      { platform, name: other },
    ]
    const error = `You already follow ${name} on ${label}.`
    assert.deepEqual(await refusal({ streamers }), [400, error])
  }
  const both = [follow('ann'), follow('ann', { platform: 'kick' })]
  assert.equal((await save({ streamers: both })).status, 200)
})

test('a server can follow up to 25 streamers', async () => {
  const streamers = Array.from({ length: 26 }, (_, i) => follow(`streamer${i}`))
  assert.deepEqual(await refusal({ streamers }), [400, LIMIT])
  assert.equal((await save({ streamers: streamers.slice(1) })).status, 200)
  assert.equal(fakes.stored.live.streamers.length, 25)
})

test('turning alerts on needs a channel, sent now or stored before', async () => {
  assert.deepEqual(await refusal({ enabled: true }), [400, NO_CHANNEL])
  const streamers = [follow('ann', { channelId: '500' })]
  assert.deepEqual(await refusal({ enabled: true, streamers }), [400, NO_CHANNEL])
  assert.equal((await save({ enabled: true, channelId: '500' })).status, 200)
  assert.deepEqual(await refusal({ channelId: null }), [400, NO_CHANNEL])
  assert.equal((await save({ enabled: false, channelId: null })).status, 200)
  fakes.stored.live = { channelId: '404' }
  assert.deepEqual(await refusal({ enabled: true }), [400, NO_CHANNEL])
})

test('a new channel must be in this server', async () => {
  for (const channelId of ['404', '600']) {
    assert.deepEqual(await refusal({ channelId }), [400, CHANNEL_GONE])
    const streamers = [follow('bob'), follow('ann', { channelId })]
    assert.deepEqual(await refusal({ streamers }), [400, CHANNEL_GONE])
  }
  brokenPath = '/channels/500'
  assert.equal((await save({ channelId: '500' })).status, 200, 'an outage does not block the save')
})

test('a new role must be in this server, but the bot does not have to be above it', async () => {
  for (const roleId of ['999', GUILD]) {
    assert.deepEqual(await refusal({ roleId }), [400, ROLE_GONE])
    assert.deepEqual(await refusal({ streamers: [follow('ann', { roleId })] }), [400, ROLE_GONE])
  }
  assert.equal((await save({ roleId: '11' })).status, 200)
  brokenPath = `/guilds/${GUILD}`
  assert.deepEqual(await refusal({ roleId: '1' }), [502, NO_DISCORD])
})

test('a stored channel or role that was deleted does not block other changes', async () => {
  const ann = follow('ann', { channelId: '405', roleId: '998' })
  fakes.stored.live = { ...DEFAULTS, enabled: true, channelId: '404', roleId: '999', streamers: [ann] }
  brokenPath = `/guilds/${GUILD}`
  const streamers = [{ ...ann, message: 'Ann!' }, follow('bob')]
  assert.equal((await save({ onEnd: 'delete', streamers })).status, 200)
  assert.deepEqual(fakes.stored.live.streamers, streamers)
  assert.equal((await save({ channelId: '500', roleId: null })).status, 200)
  assert.equal((await save({ enabled: false })).status, 200)
})

test('other sections are saved whatever is stored for live alerts, and unknown fields are not', async () => {
  const before = { enabled: true, channelId: null }
  fakes.stored.live = before
  assert.equal((await save(undefined, { prefix: '?' })).status, 200)
  assert.equal((await save({}, { prefix: '?' })).status, 200)
  assert.equal((await save({ onEnd: 'delete', checkedAt: 1 })).status, 200)
  assert.deepEqual(fakes.stored.live, { ...before, onEnd: 'delete' })
  assert.equal(fakes.stored.prefix, '?')
})

test('users who cannot manage the server are refused', async () => {
  fakes.discord['Bearer token /users/@me/guilds'][0].permissions = '0'
  assert.equal((await refusal({ streamers: [follow('ann')] }))[0], 403)
})
