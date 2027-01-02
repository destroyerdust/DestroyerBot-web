import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import ScheduledJob from '../models/ScheduledJob.js'
import { GUILD, fakeSettings } from './helpers/fakeSettings.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const NOT_VALID = 'The ticket settings are not valid.'
const NO_NAME = "The name can't be empty."
const TOO_MANY_TYPES = 'You can have up to 10 ticket types. Remove one first.'
const TOO_MANY_ROLES = 'A type can have up to 10 staff roles. Remove one first.'
const NO_ROLE = 'Pick a staff role for each new ticket type.'
const EVERYONE = "The staff role can't be @everyone."
const ROLE_GONE = 'That role no longer exists.'
const BAD_EMOJI = "I can't use that emoji. Pick a standard one or one from this server."
const NO_TITLE = "The title can't be empty."
const CHANNEL_GONE = 'That channel no longer exists.'
const ADD_A_TYPE = 'Add a ticket type first.'
const TYPES_CHANGED = 'Someone else changed the ticket types. Reload the page.'
const NO_DISCORD = 'Could not check the roles with Discord. Try again later.'
const LIMIT = 'Members can have from 1 to 5 open tickets.'
const DAYS = 'The days before a ticket closes must be a whole number from 0 to 30.'

const DEFAULTS = {
  types: [],
  panelChannelId: null,
  panelTitle: 'Need help?',
  panelDescription: 'Open a private ticket with our staff.',
  transcriptChannelId: null,
  maxOpenPerMember: 1,
  autoCloseDays: 7,
  nextNumber: 1,
  panelMessageId: null,
  panelPostedChannelId: null,
  panelProblem: null,
}
const SUPPORT = { id: 'aaa111', name: 'Support', description: '', emoji: null, staffRoleIds: ['1'] }
const REPORTS = {
  id: 'bbb222',
  name: 'Reports',
  description: 'About a member',
  emoji: '<:flag:111111111111111111>',
  staffRoleIds: ['999'],
}

let fakes
let jobs
let channels // from channel ID to the server it is in. Discord does not know the others
let brokenPath // the path that Discord does not answer
beforeEach(() => {
  fakes = fakeSettings()
  fakes.discord[`Bot bot-token /guilds/${GUILD}`].emojis = [{ id: '222222222222222222' }]
  jobs = []
  mock.method(ScheduledJob, 'create', async ({ runAt, ...job }) => jobs.push(job))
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
const save = (tickets, rest) =>
  requestGuilds('POST', `/${GUILD}/settings`, { cookies, body: { ...rest, tickets } })
const store = (tickets) => {
  fakes.stored = { guildId: GUILD, tickets: { ...DEFAULTS, ...tickets } }
}
/** Sends types together with the ones that the page loaded */
const saveTypes = (types, rest) =>
  save({ types, savedTypes: fakes.stored.tickets?.types ?? [], ...rest })
const refusal = async (respond) => {
  const before = structuredClone(fakes.stored)
  const { status, body } = await respond()
  assert.deepEqual([fakes.stored, jobs], [before, []], 'nothing is saved')
  return [status, body.error]
}
const PANEL_JOB = { type: 'ticket-panel', guildId: GUILD }

test('a server that never set up tickets gets the defaults', async () => {
  const { status, body } = await requestGuilds('GET', `/${GUILD}`, { cookies })
  assert.equal(status, 200)
  assert.deepEqual(body.settings.tickets, DEFAULTS)
})

test('each field is saved on its own and leaves the others alone', async () => {
  const values = {
    panelChannelId: '501',
    panelTitle: 'Talk to us',
    panelDescription: '',
    transcriptChannelId: '501',
    maxOpenPerMember: 5,
    autoCloseDays: 0,
  }
  for (const [field, value] of Object.entries(values)) {
    store({ types: [SUPPORT], panelChannelId: '500' })
    const before = fakes.stored.tickets
    const { status, body } = await save({ [field]: value })
    assert.equal(status, 200, field)
    assert.deepEqual(body.settings.tickets, { ...before, [field]: value })
    assert.deepEqual(fakes.stored.tickets, { ...before, [field]: value })
  }
})

test('what only the bot knows cannot be changed', async () => {
  store({ types: [SUPPORT], nextNumber: 43, panelMessageId: '900' })
  const before = fakes.stored.tickets
  const { status } = await save({
    nextNumber: 1,
    panelMessageId: '1',
    panelPostedChannelId: '1',
    panelProblem: 'x',
  })
  assert.equal(status, 200)
  assert.deepEqual(fakes.stored.tickets, before)
})

test('a new type gets its ID on the server, and the stored ones keep theirs', async () => {
  store({ types: [SUPPORT] })
  const { status } = await saveTypes([
    { ...SUPPORT, name: ' Help \n', guildId: '5' },
    { name: 'Appeals', description: ' Bans ', emoji: ' ⭐ ', staffRoleIds: ['11', '11', '2'] },
    { name: 'Art', staffRoleIds: ['1'], emoji: '<a:art:222222222222222222>' },
    { name: 'Other', staffRoleIds: ['1'], emoji: ' ' },
  ])
  assert.equal(status, 200)
  const [help, appeals, art, other] = fakes.stored.tickets.types
  assert.equal(other.emoji, null)
  assert.deepEqual(help, { ...SUPPORT, name: 'Help' })
  for (const { id } of [appeals, art]) assert.match(id, /^[0-9a-f]{12}$/)
  assert.notEqual(appeals.id, art.id)
  assert.deepEqual(
    { ...appeals, id: '' },
    { id: '', name: 'Appeals', description: 'Bans', emoji: '⭐', staffRoleIds: ['11', '2'] }
  )
})

test('an ID that is not stored is refused, so nobody can take over the tickets of a removed type', async () => {
  store({ types: [SUPPORT] })
  for (const id of ['ccc333', '', null, 5, { $ne: null }]) {
    const response = await refusal(() => saveTypes([SUPPORT, { ...SUPPORT, id }]))
    assert.deepEqual(response, [400, NOT_VALID], JSON.stringify(id))
  }
  assert.deepEqual(await refusal(() => saveTypes([SUPPORT, SUPPORT])), [400, NOT_VALID])
})

test('types that changed in Discord meanwhile are not overwritten', async () => {
  store({ types: [SUPPORT, REPORTS] })
  for (const savedTypes of [undefined, [], [SUPPORT], [SUPPORT, { ...REPORTS, staffRoleIds: [] }]]) {
    const response = await refusal(() => save({ types: [SUPPORT], savedTypes }))
    assert.deepEqual(response, [409, TYPES_CHANGED], JSON.stringify(savedTypes))
  }
  // Another field does not touch the types
  assert.equal((await save({ maxOpenPerMember: 2 })).status, 200)
  assert.deepEqual(fakes.stored.tickets.types, [SUPPORT, REPORTS])
})

test('values outside the limits or of the wrong type are refused with the reason', async () => {
  store({ types: [SUPPORT] })
  const bad = {
    panelChannelId: [[['', 'general', 500, { $ne: null }, ['500']], NOT_VALID]],
    transcriptChannelId: [[['', 'general', 500, { $ne: null }, ['500']], NOT_VALID]],
    panelTitle: [
      [[null, 5, ['hi']], NOT_VALID],
      [['', ' \n'], NO_TITLE],
      [['x'.repeat(101)], 'The title can be up to 100 characters.'],
    ],
    panelDescription: [
      [[null, 5, ['hi']], NOT_VALID],
      [['x'.repeat(2001)], 'The description can be up to 2,000 characters.'],
    ],
    maxOpenPerMember: [[[0, 6, 1.5, '2', null, [2]], LIMIT]],
    autoCloseDays: [[[-1, 31, 1.5, '2', null, [2]], DAYS]],
    types: [[[null, 'x', {}, [null], ['x'], [[]]], NOT_VALID]],
  }
  for (const [field, groups] of Object.entries(bad)) {
    for (const [values, reason] of groups) {
      for (const value of values) {
        const changes = { [field]: value, savedTypes: [SUPPORT] }
        const response = await refusal(() => save(changes, { prefix: '?' }))
        assert.deepEqual(response, [400, reason], `${field}: ${JSON.stringify(value)}`)
      }
    }
  }
  for (const tickets of [null, 'on', 0, true, [], [{}]]) {
    const response = await refusal(() => save(tickets, { prefix: '?' }))
    assert.deepEqual(response, [400, NOT_VALID], JSON.stringify(tickets))
  }
  const longest = { panelTitle: 'x'.repeat(100), panelDescription: 'x'.repeat(2000), autoCloseDays: 30 }
  assert.equal((await save(longest)).status, 200)
})

test('a type with a value that is not allowed is refused', async () => {
  store({ types: [SUPPORT] })
  const roles = (count) => Array.from({ length: count }, (_, i) => String(i + 1000))
  const bad = [
    ['name', [null, 5, undefined, ['x']], NOT_VALID],
    ['name', ['', ' \n'], NO_NAME],
    ['name', ['x'.repeat(81)], 'The name can be up to 80 characters.'],
    ['description', [null, 5, ['x']], NOT_VALID],
    ['description', ['x'.repeat(101)], 'The description of a type can be up to 100 characters.'],
    ['emoji', [5, ['⭐']], NOT_VALID],
    ['emoji', ['x', ':star:', '⭐⭐', '<:art:333333333333333333>'], BAD_EMOJI],
    ['staffRoleIds', [null, '1', [1], [null], ['admin'], [{ $ne: null }], undefined], NOT_VALID],
    ['staffRoleIds', [[]], NO_ROLE],
    ['staffRoleIds', [[GUILD]], EVERYONE],
    ['staffRoleIds', [['1', '999']], ROLE_GONE],
    ['staffRoleIds', [roles(11)], TOO_MANY_ROLES],
  ]
  for (const [field, values, reason] of bad) {
    for (const value of values) {
      const type = { name: 'New', staffRoleIds: ['1'], [field]: value }
      const response = await refusal(() => saveTypes([SUPPORT, type]))
      assert.deepEqual(response, [400, reason], `${field}: ${JSON.stringify(value)}`)
    }
  }
  const fill = (count) => Array.from({ length: count }, () => ({ name: 'New', staffRoleIds: ['1'] }))
  assert.deepEqual(await refusal(() => saveTypes(fill(11))), [400, TOO_MANY_TYPES])
  assert.equal((await saveTypes(fill(10))).status, 200)
})

test('stored types never block a save, also when their roles and emoji are gone', async () => {
  store({ types: [REPORTS] })
  brokenPath = `/guilds/${GUILD}`
  const renamed = { ...REPORTS, name: 'Member reports' }
  assert.equal((await saveTypes([renamed])).status, 200)
  // The bot allows this too. Members can't open the type then
  assert.equal((await saveTypes([{ ...renamed, staffRoleIds: [] }])).status, 200)
  assert.deepEqual(fakes.stored.tickets.types, [{ ...renamed, staffRoleIds: [] }])
  const added = await refusal(() => {
    jobs = []
    return saveTypes([{ ...renamed, staffRoleIds: ['1'] }])
  })
  assert.deepEqual(added, [502, NO_DISCORD])
})

test('a new channel must be in this server, and stored ones are not checked', async () => {
  store({ types: [SUPPORT], panelChannelId: '998', transcriptChannelId: '999' })
  for (const field of ['panelChannelId', 'transcriptChannelId']) {
    for (const id of ['600', '997']) {
      assert.deepEqual(await refusal(() => save({ [field]: id })), [400, CHANNEL_GONE], `${field} ${id}`)
    }
  }
  const { status } = await save({ panelChannelId: '998', transcriptChannelId: null })
  assert.equal(status, 200)
  assert.equal(fakes.stored.tickets.transcriptChannelId, null)
})

test('a panel needs a type', async () => {
  assert.deepEqual(await refusal(() => save({ panelChannelId: '500' })), [400, ADD_A_TYPE])
  const types = [{ name: 'Support', staffRoleIds: ['1'] }]
  assert.equal((await saveTypes(types, { panelChannelId: '500' })).status, 200)
})

test('the bot is asked to update the panel when something on it changed', async () => {
  const posted = { types: [SUPPORT], panelChannelId: '500', panelMessageId: '900' }
  for (const [stored, changes, expected] of [
    [posted, { panelTitle: 'Hi' }, 1],
    [posted, { panelDescription: 'Hi' }, 1],
    [posted, { panelChannelId: '501' }, 1],
    [posted, { types: [], savedTypes: [SUPPORT] }, 1],
    // The bot deletes the message
    [posted, { panelChannelId: null }, 1],
    [posted, { transcriptChannelId: '501', maxOpenPerMember: 2, autoCloseDays: 2 }, 0],
    [posted, undefined, 0],
    [{ types: [SUPPORT] }, { panelTitle: 'Hi' }, 0],
  ]) {
    store(stored)
    jobs = []
    assert.equal((await save(changes)).status, 200)
    assert.deepEqual(jobs, Array(expected).fill(PANEL_JOB), JSON.stringify(changes))
  }
})
