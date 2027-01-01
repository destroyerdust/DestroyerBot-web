import { after, before, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from 'node:util'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import GuildSettings from '../models/GuildSettings.js'
import ReplyCount from '../models/ReplyCount.js'
import ScheduledJob from '../models/ScheduledJob.js'
import Ticket from '../models/Ticket.js'
import { BOT, OPENER, author, fakeTicketServer, rateLimited } from './helpers/fakeTicketServer.js'
import { requestGuilds } from './helpers/requestGuilds.js'

const uri = process.env.TEST_MONGO_URI
const skip = uri ? false : 'set TEST_MONGO_URI to a throwaway MongoDB to run this'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const NO_TICKET = "That ticket doesn't exist."
const PENDING = 'Still working on the last change. Try again in a moment.'
const CLOSED = 'This ticket is closed. Reopen it first.'
const CLOSED_REPLY = 'This ticket is closed. Reopen it to reply.'
const NO_ANSWER = 'The bot has not done this yet. It may be offline.'
const UNAVAILABLE = 'Tickets are unavailable right now. Try again later.'
const TOO_FAST = 'You can send 10 replies a minute. Wait a moment and try again.'
const BUSY = 'Discord is busy. Try again in a moment.'
const NOT_STAFF = 'Insufficient permissions'
const NOT_HERE = 'Guild not found or no access'

let server
let number = 0
let output // everything the API wrote to the log

before(async () => {
  if (skip) return
  // Never the database from .env.local
  const url = new URL(uri)
  url.pathname = '/destroyerbot_web_ticket_test'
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
  output = ''
  for (const method of ['log', 'warn', 'error']) {
    mock.method(console, method, (...args) => {
      output += args.map((arg) => (typeof arg === 'string' ? arg : inspect(arg))).join(' ')
    })
  }
  process.env.BOT_TOKEN = 'bot-token'
  await Promise.all(
    [GuildCache, GuildSettings, ReplyCount, ScheduledJob, Ticket].map((m) => m.deleteMany())
  )
  server = await fakeTicketServer()
})

const request = (method, { as = 'helper', guildId = server.guildId, query, body } = {}) =>
  requestGuilds(method, `/${guildId}/tickets`, {
    query,
    body,
    // The name in this cookie can be forged
    cookies: { discord_user: '{"id":"1"}', ...(as && { discord_token: as }) },
  })
const get = (query, options) => request('GET', { query, ...options })
const post = (body, options) => request('POST', { body, ...options })
const refused = (status, error) => ({ status, body: { error } })
const done = { status: 200, body: { success: true } }
const reply = (ticket, content, options) => post({ action: 'reply', id: ticket.id, content }, options)

const open = (fields) => {
  number++
  return Ticket.create({
    guildId: server.guildId,
    number,
    typeId: 'aaa111',
    typeName: 'Support',
    threadId: String(70_000 + number),
    openerId: OPENER,
    openerName: 'Ann',
    subject: `Subject ${number}`,
    lastActivityAt: new Date(Date.now() - HOUR),
    ...fields,
  })
}
const close = (fields) =>
  open({
    status: 'closed',
    closedAt: new Date(),
    closedBy: { id: '4', name: 'Mo' },
    closeReason: 'Solved',
    ...fields,
  })
const stored = ({ id }) => Ticket.findById(id).lean()
const jobs = () => ScheduledJob.find().lean()
const listed = async (query, as) => {
  const { status, body } = await get(query, { as })
  assert.equal(status, 200, JSON.stringify(body))
  return body.tickets.map(({ subject }) => subject)
}
const messagesPath = ({ threadId }) => `/channels/${threadId}/messages`
const say = (ticket, messages, query = 'limit=50') => {
  // Discord sends the newest first
  server.answers[`GET ${messagesPath(ticket)}?${query}`] = [...messages].reverse()
}
const message = (id, fields) => ({
  id: String(id),
  type: 0,
  author: author(OPENER, 'Ann Global'),
  content: `message ${id}`,
  timestamp: '2026-12-31T10:00:00.000000+00:00',
  edited_timestamp: null,
  attachments: [],
  embeds: [],
  mentions: [],
  ...fields,
})

// Who may do what

test('only staff of the type and managers see a ticket or can change it', { skip }, async () => {
  const ticket = await open({ subject: 'Secret subject' })
  const closed = await close({ subject: 'Secret subject' })
  say(ticket, [message(1, { content: 'Secret answer' })])
  say(closed, [])
  server.answers[`GET /channels/${ticket.threadId}/thread-members?with_member=true&limit=100`] = []
  server.answers[`GET /guilds/${server.guildId}/members/search?query=an&limit=25`] = []
  server.answers[`POST ${messagesPath(ticket)}`] = (body) => message(9, { content: body.content })
  const reset = () =>
    Promise.all([
      Ticket.updateOne({ _id: ticket.id }, { $set: { request: null, claimedBy: null } }),
      Ticket.updateOne({ _id: closed.id }, { $set: { request: null } }),
    ])
  const gets = [
    { id: ticket.id },
    { id: ticket.id, people: '1' },
    { id: ticket.id, search: 'an' },
  ]
  const posts = [
    { action: 'reply', id: ticket.id, content: 'Hi' },
    { action: 'claim', id: ticket.id },
    { action: 'close', id: ticket.id, reason: '' },
    { action: 'reopen', id: closed.id },
    { action: 'add', id: ticket.id, userId: '4' },
    { action: 'remove', id: ticket.id, userId: '4' },
  ]
  const unclaim = { action: 'unclaim', id: ticket.id }

  for (const [options, status, error] of [
    [{ as: null }, 401, 'Not authenticated'],
    [{ as: 'forged' }, 401, 'Not authenticated'],
    // The person who opened it has no role, so the page shows them nothing
    [{ as: 'member' }, 403, NOT_STAFF],
    [{ as: 'mod' }, 404, NO_TICKET],
    [{ as: 'nobody' }, 404, NOT_HERE],
    [{ as: 'stranger' }, 404, NOT_HERE],
    // A manager of another server who guesses the ID
    [{ as: 'stranger', guildId: server.otherId }, 404, NO_TICKET],
  ]) {
    const before = [await stored(ticket), await stored(closed)]
    const told = []
    for (const query of gets) told.push(await get(query, options))
    for (const body of [...posts, unclaim]) told.push(await post(body, options))
    for (const response of told) {
      assert.deepEqual(response, refused(status, error), JSON.stringify(options))
    }
    assert.deepEqual([await stored(ticket), await stored(closed)], before)
  }
  assert.deepEqual(await jobs(), [])
  assert.ok(!server.calls.some(({ path }) => path.includes(ticket.threadId)), 'nothing was read or sent')

  for (const as of ['helper', 'boss', 'owner']) {
    for (const query of gets) assert.equal((await get(query, { as })).status, 200, as)
    for (const body of posts) {
      await reset()
      assert.equal((await post(body, { as })).status, 200, `${as} ${body.action}`)
    }
    await reset()
    await Ticket.updateOne({ _id: ticket.id }, { $set: { claimedBy: { id: '4', name: 'Mo' } } })
    assert.equal((await post(unclaim, { as })).status, 200, `${as} unclaim`)
  }
})

test('the list only has tickets of the types a person is staff for', { skip }, async () => {
  await open({ subject: 'support' })
  await open({ subject: 'report', typeId: 'bbb222', typeName: 'Reports' })
  await open({ subject: 'removed type', typeId: 'ccc333', typeName: 'Old' })
  await open({ subject: 'other server', guildId: server.otherId })
  assert.deepEqual(await listed({}, 'helper'), ['support'])
  assert.deepEqual(await listed({}, 'mod'), ['report'])
  assert.deepEqual((await listed({}, 'boss')).sort(), ['removed type', 'report', 'support'])
  // Asking for another type must not say that it has tickets
  assert.deepEqual(await listed({ type: 'bbb222' }, 'helper'), [])
  const { body } = await get({ type: 'bbb222' })
  assert.deepEqual([body.types, body.pages], [[{ id: 'aaa111', name: 'Support' }], 1])
  assert.ok(!JSON.stringify(body).includes('eport'))

  for (const [options, status, error] of [
    [{ as: null }, 401, 'Not authenticated'],
    [{ as: 'forged' }, 401, 'Not authenticated'],
    [{ as: 'member' }, 403, NOT_STAFF],
    [{ as: 'nobody' }, 404, NOT_HERE],
    [{ as: 'stranger' }, 404, NOT_HERE],
  ]) {
    assert.deepEqual(await get({}, options), refused(status, error))
  }
})

test('the list tells who is asking and what they may open', { skip }, async () => {
  const guild = { id: server.guildId, name: 'Fans', icon: 'abc' }
  const answer = async (as) => {
    const { guild, me, canManage, types } = (await get({}, { as })).body
    return { guild, me, canManage, types: types.map(({ name }) => name) }
  }
  assert.deepEqual(await answer('helper'), {
    guild: { ...guild, owner: false },
    me: { id: '3', name: 'Alex' },
    canManage: false,
    types: ['Support'],
  })
  assert.deepEqual(await answer('owner'), {
    guild: { ...guild, owner: true },
    me: { id: '1', name: 'Olga' },
    canManage: true,
    types: ['Support', 'Reports'],
  })
})

test('someone who loses a role or leaves loses access within a minute', { skip }, async () => {
  const ticket = await open()
  say(ticket, [])
  const later = async (minutes, task) => {
    const now = Date.now()
    const clock = mock.method(Date, 'now', () => now + minutes * MINUTE)
    await task()
    clock.mock.restore()
  }
  const status = async (as) => (await get({ id: ticket.id }, { as })).status
  for (const as of ['helper', 'boss', 'owner', 'mod']) await status(as)
  server.members[3].roles = []
  server.roles[3].permissions = '0'
  server.members[1] = undefined
  await later(1.01, async () => {
    assert.deepEqual(
      [await status('helper'), await status('boss'), await status('owner')],
      [403, 403, 404]
    )
  })
  // Nobody has to wait when an admin takes the role off the type
  assert.equal(await status('mod'), 404)
  await GuildSettings.updateOne(
    { guildId: server.guildId, 'tickets.types.id': 'bbb222' },
    { $set: { 'tickets.types.$.staffRoleIds': [] } }
  )
  assert.equal(await status('mod'), 403)
})

test('a page that asks every 5 seconds does not flood Discord with questions about roles', { skip }, async () => {
  for (let i = 0; i < 5; i++) await get()
  assert.deepEqual(
    server.calls.map(({ path }) => path).sort(),
    [`/guilds/${server.guildId}`, `/guilds/${server.guildId}/members/3`].sort()
  )
})

test('without an answer about the roles nobody gets in', { skip }, async () => {
  // The bot was removed from the server
  server.answers[`GET /guilds/${server.otherId}`] = Response.json({ code: 50001 }, { status: 403 })
  const removed = { as: 'stranger', guildId: server.otherId }
  assert.deepEqual(await get({}, removed), refused(404, NOT_HERE))
  const path = `GET /guilds/${server.guildId}/members/3`
  server.answers[path] = Response.json({}, { status: 500 })
  const NO_CHECK = 'Could not check your roles with Discord. Try again later.'
  assert.deepEqual(await get(), refused(502, NO_CHECK))
  server.answers[path] = rateLimited()
  assert.deepEqual(await get(), refused(429, BUSY))
})

test('no other page of a server opens for ticket staff', { skip }, async () => {
  const pages = [
    ['GET', ''],
    ['GET', '/channels'],
    ['GET', '/roles'],
    ['POST', '/settings'],
    ['GET', '/rolemenus'],
    ['POST', '/rolemenus'],
    ['GET', '/leaderboard'],
    ['POST', '/leaderboard'],
    ['GET', '/giveaways'],
    ['POST', '/giveaways'],
    ['GET', '/live'],
    ['GET', '/ticket-panel'],
    ['POST', '/ticket-panel'],
  ]
  for (const [method, page] of pages) {
    const response = await requestGuilds(method, `/${server.guildId}${page}`, {
      cookies: { discord_token: 'helper' },
      body: {},
    })
    assert.deepEqual(response, refused(403, NOT_STAFF), `${method} ${page}`)
  }
})

// The servers on the dashboard

const servers = async (as) => {
  const { status, body } = await requestGuilds('GET', '', { cookies: { discord_token: as } })
  assert.equal(status, 200)
  return body.guilds.map(({ id, name, access }) => ({ id, name, access }))
}

test('the dashboard also lists servers where the user is ticket staff', { skip }, async () => {
  const fans = { id: server.guildId, name: 'Fans' }
  assert.deepEqual(await servers('helper'), [{ ...fans, access: 'tickets' }])
  assert.deepEqual(await servers('boss'), [{ ...fans, access: undefined }])
  assert.deepEqual(await servers('member'), [])
  assert.deepEqual(await servers('stranger'), [
    { id: server.otherId, name: 'Other', access: undefined },
  ])
})

test('Discord is only asked about servers of the user that have tickets', { skip }, async () => {
  const guild = (id) => ({ id, name: id, permissions: '0' })
  server.answers['GET /users/@me/guilds'] = ['8', '9', server.guildId].map(guild)
  await GuildSettings.create({ guildId: '8', tickets: { types: [] } })
  assert.deepEqual((await servers('helper')).map(({ id }) => id), [server.guildId])
  const asked = server.calls.map(({ path }) => path).filter((path) => path.startsWith('/guilds/'))
  assert.ok(asked.every((path) => path.startsWith(`/guilds/${server.guildId}`)), asked.join())
})

test('a server that Discord does not answer for is left out', { skip }, async () => {
  server.answers[`GET /guilds/${server.guildId}/members/3`] = Response.json({}, { status: 500 })
  assert.deepEqual(await servers('helper'), [])
})

// The list

test('tickets that wait on staff come first, then the ones that wait the longest', { skip }, async () => {
  const ago = (hours) => new Date(Date.now() - hours * HOUR)
  await open({ subject: 'answered long ago', waitingOn: 'member', lastActivityAt: ago(9) })
  await open({ subject: 'new', waitingOn: 'staff', lastActivityAt: ago(1) })
  await open({ subject: 'waiting', waitingOn: 'staff', lastActivityAt: ago(5) })
  await open({ subject: 'answered', waitingOn: 'member', lastActivityAt: ago(2) })
  await close({ subject: 'closed first', closedAt: ago(3) })
  await close({ subject: 'closed last', closedAt: ago(1) })
  const order = ['waiting', 'new', 'answered long ago', 'answered']
  assert.deepEqual(await listed({}), order)
  assert.deepEqual(await listed({ status: 'open' }), order)
  assert.deepEqual(await listed({ status: 'closed' }), ['closed last', 'closed first'])
})

test('the list can be filtered by type and by who claimed it', { skip }, async () => {
  await open({ subject: 'mine', claimedBy: { id: '2', name: 'Bo' } })
  await open({ subject: 'theirs', claimedBy: { id: '3', name: 'Alex' } })
  await open({ subject: 'my report', typeId: 'bbb222', claimedBy: { id: '2', name: 'Bo' } })
  const sorted = async (query) => (await listed(query, 'boss')).sort()
  assert.deepEqual(await sorted({ claimed: 'me' }), ['mine', 'my report'])
  assert.deepEqual(await sorted({ type: 'bbb222' }), ['my report'])
  assert.deepEqual(await sorted({ type: 'aaa111', claimed: 'me' }), ['mine'])
  assert.deepEqual(await sorted({ type: { $ne: null }, status: ['closed'], claimed: ['me'] }), [
    'mine',
    'my report',
    'theirs',
  ])
})

test('the list has 25 tickets per page', { skip }, async () => {
  for (let i = 0; i < 26; i++) await open({ lastActivityAt: new Date(i * HOUR), subject: `t${i}` })
  const page = async (number) => {
    const { body } = await get({ page: number })
    return [body.page, body.pages, body.tickets.length, body.tickets.at(-1)?.subject]
  }
  assert.deepEqual(await page(undefined), [1, 2, 25, 't24'])
  assert.deepEqual(await page('2'), [2, 2, 1, 't25'])
  for (const [asked, shown] of [['3', 2], ['0', 1], ['-1', 1], ['x', 1], ['1.5', 1], [['2'], 1]]) {
    assert.equal((await page(asked))[0], shown, String(asked))
  }
})

test('a ticket has everything the page shows', { skip }, async () => {
  const ticket = await close({ claimedBy: { id: '3', name: 'Alex' }, problem: 'No access.' })
  say(ticket, [])
  const expected = {
    id: ticket.id,
    number: ticket.number,
    typeName: 'Support',
    threadId: ticket.threadId,
    subject: ticket.subject,
    openerId: OPENER,
    openerName: 'Ann',
    status: 'closed',
    waitingOn: 'staff',
    claimedBy: { id: '3', name: 'Alex' },
    lastActivityAt: ticket.lastActivityAt.toISOString(),
    closedAt: ticket.closedAt.toISOString(),
    closedBy: 'Mo',
    closeReason: 'Solved',
    pendingAction: null,
    problem: 'No access.',
  }
  assert.deepEqual((await get({ status: 'closed' })).body.tickets, [expected])
  assert.deepEqual((await get({ id: ticket.id })).body.ticket, expected)
})

// The conversation

test('a conversation has its messages in order, as Discord has them now', { skip }, async () => {
  const ticket = await open()
  say(ticket, [
    message(1, { content: 'Hi <b>all</b>' }),
    message(2, {
      author: { ...author('3', null), avatar: 'xyz' },
      content: 'See this',
      edited_timestamp: '2026-12-31T11:00:00.000000+00:00',
      attachments: [
        { filename: 'log.txt', url: 'https://cdn.discordapp.com/log.txt' },
        { filename: 'bad.txt', url: 'javascript:alert(1)' },
      ],
      sticker_items: [{ name: 'Wave' }],
    }),
  ])
  const { status, body } = await get({ id: ticket.id })
  assert.equal(status, 200)
  const plain = { isEdited: false, isStaff: false, embeds: [], files: [], note: '' }
  assert.deepEqual(body.messages, [
    {
      ...plain,
      id: '1',
      name: 'Ann Global',
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      time: '2026-12-31T10:00:00.000000+00:00',
      content: 'Hi <b>all</b>',
    },
    {
      ...plain,
      id: '2',
      name: 'user3',
      avatarUrl: 'https://cdn.discordapp.com/avatars/3/xyz.png?size=64',
      time: '2026-12-31T10:00:00.000000+00:00',
      isEdited: true,
      content: 'See this',
      files: [
        { name: 'log.txt', url: 'https://cdn.discordapp.com/log.txt' },
        { name: 'bad.txt', url: null },
      ],
      note: 'Sticker: Wave',
    },
  ])
  assert.deepEqual([body.hasOlder, body.messagesProblem], [false, null])
})

test('the form answers, mentions and times of Discord can be read as text', { skip }, async () => {
  const ticket = await open({
    events: [{ action: 'claimed', by: { id: '4', name: 'Mo' }, via: 'discord', at: new Date() }],
  })
  const bot = author(BOT, 'DestroyerBot')
  say(ticket, [
    message(1, {
      author: bot,
      content: `<@${OPENER}>, your ticket is open. <@&91> <@&5> will answer here.`,
      embeds: [
        {
          type: 'rich',
          title: 'No sound',
          description: 'It is quiet',
          fields: [{ name: 'Opened by', value: `<@${OPENER}>` }],
        },
        { type: 'link', title: 'A preview that Discord made' },
      ],
    }),
    message(2, { author: bot, content: '<@4> is handling this. <@12> <@!13> <#70001> <a:party:55>' }),
    message(3, { author: bot, content: 'Closes <t:1798761600:R>.', mentions: [author('12', 'Zed')] }),
  ])
  const { messages } = (await get({ id: ticket.id })).body
  assert.deepEqual(
    messages.map(({ content, embeds }) => [content, embeds]),
    [
      [
        '@Ann, your ticket is open. @Helpers @deleted role will answer here.',
        ['No sound\nIt is quiet\nOpened by\n@Ann'],
      ],
      ['@Mo is handling this. @Zed @13 #channel :party:', []],
      ['Closes 2027-01-01 00:00 UTC.', []],
    ]
  )
})

test('messages without text say what they are', { skip }, async () => {
  const ticket = await open()
  const snapshot = {
    content: 'From elsewhere',
    embeds: [],
    attachments: [{ filename: 'a.png', url: 'https://x.test/a.png' }],
  }
  say(ticket, [
    message(1, { type: 1, content: '', mentions: [author('12', 'Zed')] }),
    message(2, { type: 2, content: '', mentions: [author('12', 'Zed')] }),
    message(3, { type: 6, content: '' }),
    message(4, { content: '', poll: {} }),
    message(5, { content: '', message_snapshots: [{ message: snapshot }] }),
  ])
  const { messages } = (await get({ id: ticket.id })).body
  const NO_TEXT = 'This has no text. Open the ticket in Discord to see it.'
  assert.deepEqual(
    messages.map(({ content, note }) => [content, note]),
    [
      ['', 'Added Zed'],
      ['', 'Removed Zed'],
      ['', NO_TEXT],
      ['', NO_TEXT],
      ['From elsewhere', 'Forwarded'],
    ]
  )
  assert.deepEqual(messages[4].files, [{ name: 'a.png', url: 'https://x.test/a.png' }])
})

test('a reply from the web panel shows the staff member, and nobody else can look like one', { skip }, async () => {
  const ticket = await open()
  const content = '**A\\*lex\\_** (staff, via web): **Hello**'
  say(ticket, [
    message(1, { author: author(BOT, 'DestroyerBot'), content }),
    message(2, { author: { ...author('77', 'Evil bot'), bot: true }, content }),
    message(3, { content }),
  ])
  const { messages } = (await get({ id: ticket.id })).body
  assert.deepEqual(
    messages.map((m) => [m.name, m.isStaff, m.content]),
    [
      ['A*lex_', true, '**Hello**'],
      ['Evil bot', false, content],
      ['Ann Global', false, content],
    ]
  )
})

test('older messages load 50 at a time', { skip }, async () => {
  const ticket = await open()
  const batch = (from, count) => Array.from({ length: count }, (_, i) => message(from + i))
  say(ticket, batch(41, 50))
  say(ticket, batch(1, 40), 'limit=50&before=41')
  const first = (await get({ id: ticket.id })).body
  assert.deepEqual([first.messages[0].id, first.hasOlder], ['41', true])
  const older = (await get({ id: ticket.id, before: '41' })).body
  assert.deepEqual([older.messages.length, older.messages[0].id, older.hasOlder], [40, '1', false])
  for (const before of ['x', '1&limit=100', ['41'], { $ne: 1 }]) {
    assert.equal((await get({ id: ticket.id, before })).body.messages[0].id, '41')
  }
})

test('a ticket stays usable when its thread is gone or hidden from the bot', { skip }, async () => {
  const ticket = await open()
  const answer = async (code) => {
    server.answers[`GET ${messagesPath(ticket)}?limit=50`] = Response.json({ code }, { status: 404 })
    const { status, body } = await get({ id: ticket.id })
    return [status, body.ticket?.id, body.messages, body.messagesProblem]
  }
  const gone = 'The thread of this ticket was deleted in Discord.'
  const hidden = "I can't read this ticket. Ask an admin to check my permissions."
  assert.deepEqual(await answer(10003), [200, ticket.id, [], gone])
  assert.deepEqual(await answer(50001), [200, ticket.id, [], hidden])
  // Without Read Message History, Discord sends an empty list. A ticket always has a first message
  say(ticket, [])
  assert.equal((await get({ id: ticket.id })).body.messagesProblem, hidden)
  say(ticket, [], 'limit=50&before=5')
  assert.equal((await get({ id: ticket.id, before: '5' })).body.messagesProblem, null)
})

test('Discord being busy or down is reported, so that the page can slow down', { skip }, async () => {
  const ticket = await open()
  const path = `GET ${messagesPath(ticket)}?limit=50`
  server.answers[path] = rateLimited(0.01)
  assert.deepEqual(await get({ id: ticket.id }), refused(429, BUSY))
  assert.equal(server.calls.filter(({ path }) => path.includes('messages')).length, 1, 'no retries')
  server.answers[path] = Response.json({}, { status: 500 })
  const NO_MESSAGES = 'Could not load the messages from Discord. Try again later.'
  assert.deepEqual(await get({ id: ticket.id }), refused(502, NO_MESSAGES))
})

test('the people in a ticket are listed without the bot', { skip }, async () => {
  const ticket = await open()
  const inThread = (user, nick) => ({ user_id: user.id, member: { user, nick, roles: [] } })
  server.answers[`GET /channels/${ticket.threadId}/thread-members?with_member=true&limit=100`] = [
    inThread(author(BOT, 'DestroyerBot')),
    inThread(author(OPENER, 'x'), 'Ann'),
    inThread(author('12', 'Zed')),
  ]
  const { body } = await get({ id: ticket.id, people: '1' })
  const avatarUrl = 'https://cdn.discordapp.com/embed/avatars/0.png'
  assert.deepEqual(body, {
    people: [
      { id: OPENER, name: 'Ann', username: 'user11', avatarUrl },
      { id: '12', name: 'Zed', username: 'user12', avatarUrl },
    ],
  })
  server.answers[`GET /channels/${ticket.threadId}/thread-members?with_member=true&limit=100`] =
    Response.json({}, { status: 500 })
  const NO_PEOPLE = 'Could not load the people from Discord. Try again later.'
  assert.deepEqual(await get({ id: ticket.id, people: '1' }), refused(502, NO_PEOPLE))
})

test('people to add can be found by name', { skip }, async () => {
  const ticket = await open()
  server.answers[`GET /guilds/${server.guildId}/members/search?query=Mo+x&limit=25`] = [server.members[4]]
  const { body } = await get({ id: ticket.id, search: ' Mo x ' })
  assert.deepEqual(body.people.map(({ id, name }) => [id, name]), [['4', 'Mo']])
  for (const search of ['', '  ', ['x'], 'x'.repeat(101)]) {
    assert.equal((await get({ id: ticket.id, search })).status, 400, JSON.stringify(search))
  }
})

test('tickets that do not exist and IDs that are no ID are not found', { skip }, async () => {
  const own = await open()
  for (const id of ['65f0000000000000000000a1', 'x', '', null, 5, [own.id], { $ne: null }, { _bsontype: 'ObjectId', id: own.id }]) {
    for (const action of ['reply', 'claim', 'unclaim', 'close', 'reopen', 'add', 'remove']) {
      const body = { action, id, content: 'Hi', reason: '', userId: '4' }
      assert.deepEqual(await post(body), refused(404, NO_TICKET), `${action} ${JSON.stringify(id)}`)
    }
    assert.deepEqual(await get({ id }), refused(404, NO_TICKET))
  }
  assert.equal((await stored(own)).request, null)
})

// Replies

test('a reply is posted with the name of the staff member, and pings only the opener', { skip }, async () => {
  server.members[3].nick = '**Al_ex** <@&92>'
  const ticket = await open({ waitingOn: 'staff', warnedAt: new Date() })
  server.answers[`POST ${messagesPath(ticket)}`] = (body) =>
    message(99, { author: author(BOT, 'DestroyerBot'), content: body.content })
  const { status, body } = await reply(ticket, `  Hi <@${OPENER}> @everyone \n`)
  assert.equal(status, 200)
  const [sent] = server.calls.filter(({ method }) => method === 'POST')
  assert.deepEqual(sent.body, {
    content: `**\\*\\*Al\\_ex\\*\\* \\<\\@&92\\>** (staff, via web): Hi <@${OPENER}> @everyone`,
    allowed_mentions: { parse: [], users: [OPENER] },
  })
  assert.deepEqual(
    [body.message.id, body.message.name, body.message.isStaff, body.message.content],
    ['99', '**Al_ex** <@&92>', true, 'Hi @Ann @everyone']
  )
  const { waitingOn, warnedAt, lastActivityAt } = await stored(ticket)
  assert.deepEqual([waitingOn, warnedAt], ['member', null])
  assert.ok(Date.now() - lastActivityAt < MINUTE)
})

test('staff who opened a ticket still wait for other staff after their own reply', { skip }, async () => {
  const ticket = await open({ openerId: '3' })
  server.answers[`POST ${messagesPath(ticket)}`] = message(99)
  assert.equal((await reply(ticket, 'More details')).status, 200)
  assert.equal((await stored(ticket)).waitingOn, 'staff')
})

test('a reply can be as long as Discord allows after the name', { skip }, async () => {
  const ticket = await open()
  say(ticket, [])
  server.answers[`POST ${messagesPath(ticket)}`] = message(99)
  const { maxReplyLength } = (await get({ id: ticket.id })).body
  assert.equal(maxReplyLength, 2000 - '**Alex** (staff, via web): '.length)
  assert.equal((await reply(ticket, 'x'.repeat(maxReplyLength))).status, 200)
  assert.equal(server.calls.at(-1).body.content.length, 2000)
  const TOO_LONG = `A reply can be up to ${maxReplyLength.toLocaleString('en-US')} characters.`
  assert.deepEqual(await reply(ticket, 'x'.repeat(maxReplyLength + 1)), refused(400, TOO_LONG))
  for (const content of ['', ' \n', null, undefined, 5, ['x'], { a: 1 }]) {
    assert.deepEqual(await reply(ticket, content), refused(400, 'Write a reply first.'))
  }
  assert.equal(server.calls.filter(({ method }) => method === 'POST').length, 1)
})

test('a closed ticket takes no reply', { skip }, async () => {
  const ticket = await close()
  assert.deepEqual(await reply(ticket, 'Hi'), refused(409, CLOSED_REPLY))
  assert.ok(!server.calls.some(({ method }) => method === 'POST'))
})

test('a person can send 10 replies a minute, also at the same moment', { skip }, async () => {
  const tickets = [await open(), await open()]
  for (const ticket of tickets) server.answers[`POST ${messagesPath(ticket)}`] = () => message(99)
  const now = Math.floor(Date.now() / MINUTE) * MINUTE
  let time = now
  mock.method(Date, 'now', () => time)
  const answers = await Promise.all(Array.from({ length: 12 }, (_, i) => reply(tickets[i % 2], 'Hi')))
  const limited = answers.filter(({ status }) => status !== 200)
  assert.deepEqual(limited, [refused(429, TOO_FAST), refused(429, TOO_FAST)])
  assert.equal(server.calls.filter(({ method }) => method === 'POST').length, 10)
  assert.equal((await reply(tickets[0], 'Hi', { as: 'boss' })).status, 200, 'others are not limited')
  time = now + MINUTE
  assert.equal((await reply(tickets[0], 'Hi')).status, 200)
})

test('a reply that Discord refuses changes nothing and says why', { skip }, async () => {
  const ticket = await open()
  const before = await stored(ticket)
  for (const [answer, status, error] of [
    [rateLimited(), 429, BUSY],
    [Response.json({}, { status: 500 }), 502, 'Discord did not accept the reply. Try again.'],
    [Response.json({ code: 10003 }, { status: 404 }), 409, 'The thread of this ticket was deleted in Discord.'],
    [
      Response.json({ code: 50013 }, { status: 403 }),
      409,
      "I can't write in this ticket. Ask an admin to check my permissions.",
    ],
  ]) {
    server.answers[`POST ${messagesPath(ticket)}`] = answer
    assert.deepEqual(await reply(ticket, 'Hi'), refused(status, error))
  }
  assert.deepEqual(await stored(ticket), before)
})

test('a reply that was sent counts as sent, also if MongoDB fails right after', { skip }, async () => {
  const ticket = await open()
  server.answers[`POST ${messagesPath(ticket)}`] = message(99)
  mock.method(Ticket, 'updateOne', async () => {
    throw new mongoose.mongo.MongoNetworkError('down')
  })
  assert.equal((await reply(ticket, 'Hi')).status, 200)
})

// Changes that the bot carries out

test('each change is left to the bot, with who asked for it', { skip }, async () => {
  const mo = { id: '4', name: 'Mo' }
  for (const [ticket, body, expected] of [
    [await open(), { action: 'claim' }, {}],
    [await open({ claimedBy: mo }), { action: 'unclaim' }, {}],
    [await open(), { action: 'close', reason: '  Solved \n' }, { reason: 'Solved' }],
    [await open(), { action: 'close' }, {}],
    [await close(), { action: 'reopen' }, {}],
    [await open(), { action: 'add', userId: '12' }, { userId: '12' }],
    [await open(), { action: 'remove', userId: '12' }, { userId: '12' }],
  ]) {
    await ScheduledJob.deleteMany()
    await Ticket.updateOne({ _id: ticket.id }, { $set: { problem: 'An older problem' } })
    const before = await stored(ticket)
    // The page can't choose who it is
    const response = await post({ ...body, id: ticket.id, by: mo, via: 'discord' })
    assert.deepEqual(response, done, body.action)
    const { request, updatedAt, ...after } = await stored(ticket)
    const { id, requestedAt, ...asked } = request
    assert.deepEqual(asked, {
      action: body.action,
      by: { id: '3', name: 'Alex' },
      reason: '',
      userId: null,
      ...expected,
    })
    assert.ok(id.length > 10 && Math.abs(requestedAt - Date.now()) < MINUTE)
    const { request: _, updatedAt: __, ...unchanged } = before
    assert.deepEqual(after, { ...unchanged, problem: null }, 'only the bot changes the rest')
    const [job, ...others] = await jobs()
    assert.deepEqual(
      [job.type, job.guildId, job.status, job.data, others],
      ['ticket-request', server.guildId, 'pending', { ticketId: ticket.id }, []]
    )
    assert.ok(Math.abs(job.runAt - Date.now()) < MINUTE)
  }
})

test('each change is refused in the wrong state', { skip }, async () => {
  const alex = { id: '3', name: 'Alex' }
  const mo = { id: '4', name: 'Mo' }
  for (const [fields, body, error] of [
    [{ claimedBy: mo }, { action: 'claim' }, 'Mo already claimed this.'],
    [{ claimedBy: alex }, { action: 'claim' }, 'You already claimed this.'],
    [{ status: 'closed' }, { action: 'claim' }, CLOSED],
    [{}, { action: 'unclaim' }, 'Nobody has claimed this.'],
    [{ status: 'closed', claimedBy: mo }, { action: 'unclaim' }, CLOSED],
    [{ status: 'closed' }, { action: 'close' }, 'This ticket is already closed.'],
    [{}, { action: 'reopen' }, 'This ticket is already open.'],
    [{ status: 'closed' }, { action: 'add', userId: '12' }, CLOSED],
    [{ status: 'closed' }, { action: 'remove', userId: '12' }, CLOSED],
  ]) {
    const ticket = await open(fields)
    assert.deepEqual(await post({ ...body, id: ticket.id }), refused(409, error), JSON.stringify(body))
    assert.equal((await stored(ticket)).request, null)
  }
  const ticket = await open()
  const OPENER_STAYS = "You can't remove the person who opened the ticket."
  const removal = { action: 'remove', id: ticket.id, userId: OPENER }
  assert.deepEqual(await post(removal), refused(400, OPENER_STAYS))
  for (const userId of ['', 'x', 12, ['12'], { $ne: null }, undefined, null]) {
    for (const action of ['add', 'remove']) {
      const response = await post({ action, id: ticket.id, userId })
      assert.deepEqual(response, refused(400, 'Pick a person first.'), JSON.stringify(userId))
    }
  }
  for (const reason of [5, ['x'], null, { a: 1 }]) {
    assert.equal((await post({ action: 'close', id: ticket.id, reason })).status, 400)
  }
  const LONG = 'The reason can be up to 500 characters.'
  const closing = (length) => ({ action: 'close', id: ticket.id, reason: 'x'.repeat(length) })
  assert.deepEqual(await post(closing(501)), refused(400, LONG))
  assert.deepEqual(await jobs(), [])
  assert.deepEqual(await post(closing(500)), done)
})

test('of two people who claim at the same moment the first wins', { skip }, async () => {
  const ticket = await open()
  const claim = { action: 'claim', id: ticket.id }
  const answers = await Promise.all([post(claim), post(claim, { as: 'boss' })])
  const winner = (await stored(ticket)).request.by.name
  assert.deepEqual(
    answers.sort((a, b) => a.status - b.status),
    [done, refused(409, `${winner} already claimed this.`)]
  )
  assert.equal((await jobs()).length, 1)
})

test('a change waits for a pending one, and replaces one that got lost', { skip }, async () => {
  const pending = (minutes) => ({
    id: 'old',
    action: 'close',
    by: { id: '4', name: 'Mo' },
    requestedAt: new Date(Date.now() - minutes * MINUTE),
  })
  const shown = async () => {
    const [{ pendingAction, problem }] = (await get()).body.tickets
    return [pendingAction, problem]
  }
  const ticket = await open({ request: pending(4) })
  assert.deepEqual(await shown(), ['close', null])
  const claim = { action: 'claim', id: ticket.id }
  assert.deepEqual(await post(claim), refused(409, PENDING))
  assert.equal((await stored(ticket)).request.id, 'old')
  await Ticket.updateOne({ _id: ticket.id }, { $set: { request: pending(6) } })
  assert.deepEqual(await shown(), [null, NO_ANSWER])
  assert.deepEqual(await post(claim), done)
  assert.deepEqual(await shown(), ['claim', null])
})

test('a change is undone when the bot cannot be asked', { skip }, async () => {
  const ticket = await open()
  mock.method(ScheduledJob, 'create', async () => {
    throw new mongoose.mongo.MongoNetworkError('down')
  })
  const claim = { action: 'claim', id: ticket.id }
  assert.deepEqual(await post(claim), refused(503, UNAVAILABLE))
  assert.equal((await stored(ticket)).request, null)
})

test('unknown actions are refused', { skip }, async () => {
  const { id } = await open()
  for (const body of [undefined, null, 'x', {}, { id }, { action: 'constructor', id }, { action: ['claim'], id }]) {
    assert.deepEqual(await post(body), refused(400, 'Unknown action'), JSON.stringify(body))
  }
})

test('what people write never gets into the log', { skip }, async () => {
  const secret = 'hunter2'
  const ticket = await open({ subject: secret })
  say(ticket, [message(1, { content: secret })])
  await get()
  await get({ id: ticket.id })
  await get({ id: ticket.id, people: '1' })
  for (const status of [200, 400, 500]) {
    server.answers[`POST ${messagesPath(ticket)}`] = () =>
      Response.json({ ...message(9, { content: secret }), message: secret }, { status })
    await reply(ticket, secret)
  }
  mock.method(ScheduledJob, 'create', async () => {
    throw new Error('down')
  })
  await post({ action: 'close', id: ticket.id, reason: secret })
  await post({ action: 'close', id: ticket.id, reason: secret.repeat(100) })
  assert.ok(output.includes(`/channels/${ticket.threadId}/messages`), 'requests are logged')
  assert.ok(!output.includes(secret), 'without what people wrote')
})
