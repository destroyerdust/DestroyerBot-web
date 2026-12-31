import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import RoleMenu from '../models/RoleMenu.js'
import handler from '../api/guilds/[guildId]/rolemenus.js'

const GUILD = '100'
const OTHER_GUILD = '200'
const ID = '65f0000000000000000000a1'
const EMOJI = '<:car:123456789012345678>'
const role = (id, position, extra) => ({ id, name: `role ${id}`, position, permissions: '0', ...extra })
const entry = (roleId, extra) => ({ roleId, label: `label ${roleId}`, emoji: null, ...extra })
const FIELDS = {
  title: 'Games',
  description: 'Pick some',
  style: 'buttons',
  mode: 'several',
  requiredRoleId: null,
  roles: [entry('1')],
}
const POSTED = { channelId: '500', messageId: '900' }

const CANNOT_GIVE = "I can't give out that role. Move my role above it, or pick another."
const TOO_HIGH = 'You can only pick roles below your own highest role.'
const ROLE_GONE = 'That role no longer exists.'
const LIMIT = "You've reached the limit of 25."
const BAD_EMOJI = "I can't use that emoji. Pick a standard one or one from this server."
const NO_MENU = "That menu doesn't exist."
const CHANGED = 'This menu changed. Reload the page.'
const UNAVAILABLE = 'Role menus are unavailable right now. Try again later.'
const cannotPost = (channel) => `I can't post in ${channel}. Check my permissions there.`

let docs // the rolemenus collection
let roles
let guild
let channels
let posts // Discord's messages by `channel/message`
let refusals // `METHOD /path` to the error Discord answers with
let events // changes to the database and to posts, in order

const same = (doc, filter) =>
  Object.entries(filter).every(([field, want]) => {
    assert.ok(typeof want !== 'object' || want instanceof mongoose.Types.ObjectId, 'no operators')
    return String(doc[field]) === String(want)
  })
const find = (filter) => docs.find((doc) => same(doc, filter)) ?? null
const copy = (doc) => doc && { ...doc, roles: structuredClone(doc.roles) }

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  process.env.BOT_TOKEN = 'bot-token'
  docs = []
  posts = {}
  refusals = {}
  events = []
  mock.method(mongoose, 'connect', async () => mongoose)
  mock.method(GuildCache, 'findOne', async () => null)
  mock.method(GuildCache, 'findOneAndUpdate', async () => null)

  const { collection } = RoleMenu
  mock.method(collection, 'find', (filter) => ({
    toArray: async () => docs.filter((doc) => same(doc, filter)).map(copy),
  }))
  mock.method(collection, 'findOne', async (filter) => copy(find(filter)))
  mock.method(collection, 'countDocuments', async (f) => docs.filter((doc) => same(doc, f)).length)
  mock.method(collection, 'insertOne', async (doc) => void docs.push(copy(doc)))
  mock.method(collection, 'updateOne', async (filter, { $set = {}, $inc = {} }) => {
    const doc = find(filter)
    if (!doc) return { matchedCount: 0 }
    Object.assign(doc, structuredClone($set))
    for (const [field, by] of Object.entries($inc)) doc[field] += by
    events.push('save')
    return { matchedCount: 1 }
  })
  mock.method(collection, 'findOneAndDelete', async (filter) => {
    const doc = find(filter)
    if (doc) {
      docs = docs.filter((other) => other !== doc)
      events.push('delete menu')
    }
    return doc
  })

  roles = [
    role(GUILD, 0),
    role('1', 1),
    role('2', 2),
    role('3', 3),
    role('4', 4, { managed: true }),
    role('6', 6),
    role('10', 10, { permissions: String(1 << 28) }),
    role('11', 11),
  ]
  guild = { id: GUILD, name: 'Server', permissions: '32' }
  channels = {
    500: { id: '500', guild_id: GUILD, type: 0, name: 'games' },
    501: { id: '501', guild_id: GUILD, type: 0, name: 'roles' },
    502: { id: '502', guild_id: GUILD, type: 2, name: 'Voice' },
    600: { id: '600', guild_id: OTHER_GUILD, type: 0, name: 'secret' },
  }
  let nextMessage = 901
  mock.method(globalThis, 'fetch', async (url, { method = 'GET', headers, body }) => {
    const path = url.replace(/^https:\/\/discord\.com\/api(\/v10)?/, '')
    const refusal = refusals[`${method} ${path}`]
    if (refusal instanceof Error) throw refusal
    if (refusal) return Response.json({ code: refusal }, { status: 400 })

    const isUser = headers.Authorization === 'Bearer token'
    if (!isUser) assert.equal(headers.Authorization, 'Bot bot-token')
    if (path === '/users/@me/guilds') return Response.json([guild])
    if (path === '/users/@me') return Response.json({ id: isUser ? 'admin' : 'bot' })
    if (path === `/guilds/${GUILD}`) {
      const emojis = [{ id: '123456789012345678', name: 'car' }]
      return Response.json({ owner_id: 'owner', roles, emojis })
    }
    if (path === `/guilds/${GUILD}/members/admin`) return Response.json({ roles: ['6'] })
    if (path === `/guilds/${GUILD}/members/bot`) return Response.json({ roles: ['10'] })

    const [, channelId, messageId] = path.match(/^\/channels\/(\d+)(?:\/messages\/?(\d+)?)?$/)
    if (method === 'GET') {
      const channel = channels[channelId]
      return Response.json(channel ?? { code: 10003 }, { status: channel ? 200 : 404 })
    }
    const post = `${channelId}/${messageId ?? nextMessage}`
    if (messageId && !posts[post]) return Response.json({ code: 10008 }, { status: 404 })
    events.push(`${method} ${post}`)
    if (method === 'DELETE') {
      delete posts[post]
      return new Response(null, { status: 204 })
    }
    posts[post] = JSON.parse(body)
    const id = messageId ?? String(nextMessage++)
    return Response.json({ id, embeds: posts[post].embeds })
  })
})

async function request(method, body, { cookies = { discord_token: 'token' }, guildId = GUILD } = {}) {
  const result = {}
  const res = {
    setHeader() {},
    status(code) {
      result.status = code
      return this
    },
    json(value) {
      result.body = JSON.parse(JSON.stringify(value))
      return this
    },
  }
  await handler({ method, headers: {}, cookies, query: { guildId }, body }, res)
  return result
}
const send = (body) => request('POST', body)
const create = (menu) => send({ action: 'create', menu: { ...FIELDS, ...menu } })
const save = (menu, extra) =>
  send({ action: 'save', id: ID, version: 0, menu: { ...FIELDS, ...menu }, ...extra })
const post = (channelId, id = ID) => send({ action: 'post', id, channelId })

function store(menu) {
  const doc = {
    _id: new mongoose.Types.ObjectId(ID),
    __v: 0,
    guildId: GUILD,
    ...structuredClone(FIELDS),
    channelId: null,
    messageId: null,
    createdBy: 'someone',
    ...menu,
  }
  docs.push(doc)
  if (doc.messageId) posts[`${doc.channelId}/${doc.messageId}`] = { embeds: [{ title: 'old' }] }
  return doc
}

async function refused(response, status, error) {
  const before = structuredClone(docs.map((doc) => ({ ...doc, _id: String(doc._id) })))
  const result = await response()
  assert.equal(result.status, status, JSON.stringify(result.body))
  if (error) assert.equal(result.body.error, error)
  assert.deepEqual(docs.map((doc) => ({ ...doc, _id: String(doc._id) })), before, 'nothing changed')
}

test('the menus of this server are listed by title', async () => {
  const newId = () => new mongoose.Types.ObjectId()
  store({ title: 'pings' })
  store({ _id: newId(), title: 'Zones' })
  store({ _id: newId(), title: 'Colors', ...POSTED })
  store({ _id: newId(), title: 'Not ours', guildId: OTHER_GUILD })
  const { status, body } = await request('GET')
  assert.equal(status, 200)
  assert.deepEqual(body.menus.map(({ title }) => title), ['Colors', 'pings', 'Zones'])
  assert.deepEqual(body.menus[1], {
    id: ID,
    version: 0,
    ...FIELDS,
    title: 'pings',
    channelId: null,
    messageId: null,
  })
})

test('a menu is created as a draft, with the ID of the admin who made it', async () => {
  const menu = {
    title: ' Games ',
    style: 'dropdown',
    mode: 'one',
    requiredRoleId: '11',
    roles: [entry('2', { emoji: EMOJI }), entry('1', { label: '  ' })],
  }
  const { status, body } = await create({ ...menu, guildId: OTHER_GUILD, messageId: '1' })
  assert.equal(status, 200)
  assert.match(body.menu.id, /^[0-9a-f]{24}$/)
  const expected = {
    ...menu,
    description: 'Pick some',
    title: 'Games',
    roles: [entry('2', { emoji: EMOJI }), entry('1', { label: 'role 1' })],
    channelId: null,
    messageId: null,
  }
  assert.deepEqual(body.menu, { ...expected, id: body.menu.id, version: 0 })
  assert.equal(docs[0].createdBy, 'admin')
  assert.equal(docs[0].guildId, GUILD)
  assert.deepEqual((await request('GET')).body.menus, [body.menu])
  assert.deepEqual(posts, {})
})

test('values at each limit are accepted', async () => {
  roles.push(...Array.from({ length: 25 }, (_, i) => role(String(1000 + i), 1)))
  roles.find(({ id }) => id === '1').name = 'n'.repeat(100)
  const many = Array.from({ length: 24 }, (_, i) => entry(String(1000 + i)))
  const { status, body } = await create({
    title: 't'.repeat(100),
    description: 'd'.repeat(2000),
    roles: [entry('1', { label: '' }), ...many],
  })
  assert.equal(status, 200)
  assert.equal(body.menu.roles.length, 25)
  assert.equal(body.menu.roles[0].label, 'n'.repeat(80))
  assert.equal((await create({ title: 'x', description: '', roles: [] })).status, 200)
  assert.equal((await create({ roles: [entry('1', { label: 'l'.repeat(80) })] })).status, 200)
})

test('values outside the limits or of the wrong type are refused', async () => {
  const bad = {
    title: ['', '  ', 't'.repeat(101), null, 5, ['x'], { $ne: '' }],
    description: ['d'.repeat(2001), null, 5, {}],
    style: ['links', '', null, ['buttons']],
    mode: ['many', '', null, ['one']],
    requiredRoleId: ['', 5, ['1'], { $ne: null }, undefined],
    roles: [
      'x',
      null,
      {},
      [null],
      ['1'],
      [{ roleId: '1' }],
      [entry(1)],
      [entry({ $ne: '1' })],
      [entry('1', { label: 5 })],
      [entry('1', { label: 'l'.repeat(81) })],
      [entry('1', { emoji: 5 })],
      [entry('1', { emoji: undefined })],
      [entry('1'), entry('1')],
    ],
  }
  store()
  for (const [field, values] of Object.entries(bad)) {
    for (const value of values) {
      await refused(() => create({ [field]: value }), 400)
      await refused(() => save({ [field]: value }), 400)
    }
  }
  for (const menu of [undefined, null, 'x', []]) {
    await refused(() => send({ action: 'create', menu }), 400)
  }
})

test('a 26th role and a 26th menu are refused', async () => {
  const many = Array.from({ length: 26 }, (_, i) => entry(String(1000 + i)))
  await refused(() => create({ roles: many }), 400, LIMIT)
  for (let i = 0; i < 24; i++) store({ _id: new mongoose.Types.ObjectId() })
  store({ _id: new mongoose.Types.ObjectId(), guildId: OTHER_GUILD })
  assert.equal((await create()).status, 200)
  await refused(create, 400, LIMIT)
})

test('roles that cannot be given out, are too high or do not exist are refused', async () => {
  store()
  for (const [id, error] of [
    ['4', CANNOT_GIVE],
    ['10', CANNOT_GIVE],
    ['11', CANNOT_GIVE],
    [GUILD, CANNOT_GIVE],
    ['6', TOO_HIGH],
    ['999', ROLE_GONE],
  ]) {
    await refused(() => create({ roles: [entry(id)] }), 400, error)
    await refused(() => save({ roles: [entry('1'), entry(id)] }), 400, error)
  }
  for (const requiredRoleId of ['999', GUILD]) {
    await refused(() => create({ requiredRoleId }), 400, ROLE_GONE)
  }
})

test('roles stored earlier by a higher admin do not block a save', async () => {
  store({ roles: [entry('6'), entry('11')] })
  const { status, body } = await save({ title: 'New', roles: [entry('11'), entry('6'), entry('2')] })
  assert.equal(status, 200)
  assert.deepEqual(body.menu.roles.map(({ roleId }) => roleId), ['11', '6', '2'])
})

test('an admin cannot open a menu that has a role above their own', async () => {
  const error =
    "This menu has a role that isn't below your own highest role, so you can't change who can use it."
  const menu = { requiredRoleId: '11', roles: [entry('1'), entry('6')] }
  store(menu)
  await refused(() => save({ ...menu, requiredRoleId: null }), 400, error)
  await refused(() => save({ ...menu, requiredRoleId: '2' }), 400, error)
  await refused(() => post('500'), 400, error)
  assert.deepEqual(posts, {})

  assert.equal((await save({ ...menu, title: 'New' })).status, 200)
  const withoutHighRole = { requiredRoleId: null, roles: [entry('1')] }
  assert.equal((await save(withoutHighRole, { version: 1 })).status, 200)
  assert.equal((await post('500')).status, 200)
})

test('deleted roles are taken out of a menu before it is posted', async () => {
  store({ roles: [entry('999'), entry('1')] })
  const { body } = await post('500')
  assert.deepEqual(body.menu.roles, [entry('1')])
  const [{ components }] = Object.values(posts)
  assert.deepEqual(components[0].components.map(({ label }) => label), ['label 1'])

  docs = []
  store({ roles: [entry('999')] })
  await refused(() => post('500'), 400, 'Add at least one role before posting this menu.')
})

test('a stored role that was deleted on the server is dropped', async () => {
  store({ roles: [entry('999'), entry('1')] })
  const { status, body } = await save({ roles: [entry('999'), entry('1')] })
  assert.equal(status, 200)
  assert.deepEqual(body.menu.roles, [entry('1')])
  assert.deepEqual(docs[0].roles, [entry('1')])
})

test('a required role that was deleted does not block other changes', async () => {
  store({ requiredRoleId: '999' })
  const { status, body } = await save({ title: 'New', requiredRoleId: '999' })
  assert.equal(status, 200)
  assert.deepEqual([body.menu.title, body.menu.requiredRoleId], ['New', '999'])
})

test('standard emoji and emoji of this server are accepted, others are refused', async () => {
  for (const emoji of ['🎮', '♟️', '♟', '👩‍💻', '🇧🇪', '👍🏽', '1️⃣', EMOJI, '<a:car:123456789012345678>']) {
    const { status, body } = await create({ roles: [entry('1', { emoji })] })
    assert.equal(status, 200, emoji)
    assert.equal(body.menu.roles[0].emoji, emoji)
  }
  for (const emoji of ['', 'x', '1', '🎮🎮', ':car:', '<:car:1>', '<:other:123456789012345679>']) {
    await refused(() => create({ roles: [entry('1', { emoji })] }), 400, BAD_EMOJI)
  }
})

test('an emoji that was deleted on the server only blocks the role it is new for', async () => {
  const gone = '<:gone:123456789012345679>'
  store({ roles: [entry('1', { emoji: gone }), entry('2')] })
  const kept = [entry('1', { emoji: gone, label: 'New' }), entry('2')]
  assert.equal((await save({ roles: kept })).status, 200)
  const moved = [entry('1'), entry('2', { emoji: gone })]
  await refused(() => save({ roles: moved }, { version: 1 }), 400, BAD_EMOJI)
})

test('the order of the roles is kept, also in the post', async () => {
  store({ roles: [entry('1'), entry('2'), entry('3')], ...POSTED })
  const reordered = [entry('3'), entry('1'), entry('2')]
  const { body } = await save({ roles: reordered })
  assert.deepEqual(body.menu.roles, reordered)
  assert.deepEqual((await request('GET')).body.menus[0].roles, reordered)
  assert.deepEqual(
    posts['500/900'].components[0].components.map(({ custom_id }) => custom_id),
    ['3', '1', '2'].map((id) => `rolemenu:${ID}:${id}`)
  )
})

test('saving a posted menu updates its post without pinging anyone', async () => {
  store(POSTED)
  const { status, body } = await save({ title: '@everyone' })
  assert.equal(status, 200)
  assert.equal(body.menu.version, 1)
  assert.equal(body.warning, undefined)
  assert.equal(posts['500/900'].embeds[0].title, '@everyone')
  assert.deepEqual(posts['500/900'].allowed_mentions, { parse: [] })
  assert.deepEqual(events, ['save', 'PATCH 500/900'])
})

test('saving a draft posts nothing', async () => {
  store()
  assert.equal((await save({ title: 'New' })).status, 200)
  assert.deepEqual(events, ['save'])
})

test('a save from an old tab is refused', async () => {
  store({ __v: 3, ...POSTED })
  for (const version of [2, 4, '3', undefined, { $gt: 0 }]) {
    await refused(() => save({ title: 'Old' }, { version }), 409, CHANGED)
  }
  assert.deepEqual(events, [])
  assert.equal((await save({ title: 'New' }, { version: 3 })).status, 200)
})

test('a menu that changes while it is being saved is not overwritten', async () => {
  store(POSTED)
  const { findOne } = RoleMenu.collection
  mock.method(RoleMenu.collection, 'findOne', async (filter) => {
    const loaded = await findOne(filter)
    Object.assign(docs[0], { title: 'From Discord', __v: 1 })
    return loaded
  })
  const { status, body } = await save({ title: 'From the web' })
  assert.deepEqual([status, body.error], [409, CHANGED])
  assert.equal(docs[0].title, 'From Discord')
  assert.deepEqual(events, [])
})

test('a post that was deleted by hand marks the menu as not posted', async () => {
  for (const [path, code] of [
    ['a missing message', 10008],
    ['a missing channel', 10003],
  ]) {
    docs = []
    store(POSTED)
    refusals = { 'PATCH /channels/500/messages/900': code }
    const { status, body } = await save({ title: 'New' })
    assert.equal(status, 200, path)
    assert.deepEqual([body.menu.channelId, body.menu.messageId, body.menu.title], [null, null, 'New'])
    assert.deepEqual([docs[0].channelId, docs[0].messageId], [null, null])
    assert.equal(body.menu.version, docs[0].__v)
    assert.equal((await post('501')).status, 200)
  }
})

test('a menu is saved with a warning when its post cannot be updated', async () => {
  for (const [refusal, reason] of [
    [50001, cannotPost('that channel')],
    [50035, BAD_EMOJI],
    [new TypeError('fetch failed'), 'Try again later.'],
  ]) {
    docs = []
    store(POSTED)
    refusals = { 'PATCH /channels/500/messages/900': refusal }
    const { status, body } = await save({ title: 'New' })
    assert.equal(status, 200)
    assert.ok(body.warning.endsWith(reason), body.warning)
    assert.equal(body.menu.messageId, '900')
    assert.equal(docs[0].title, 'New')
  }
})

test('posting sends the menu without pinging anyone and stores where it is', async () => {
  store()
  const { status, body } = await post('500')
  assert.equal(status, 200)
  assert.deepEqual([body.menu.channelId, body.menu.messageId], ['500', '901'])
  assert.deepEqual([docs[0].channelId, docs[0].messageId], ['500', '901'])
  assert.equal(body.menu.version, docs[0].__v)
  assert.deepEqual(posts['500/901'], {
    embeds: [{ title: 'Games', description: 'Pick some', color: 0x5865f2 }],
    components: [
      {
        type: 1,
        components: [{ type: 2, style: 2, label: 'label 1', custom_id: `rolemenu:${ID}:1` }],
      },
    ],
    allowed_mentions: { parse: [] },
  })
})

test('moving a menu deletes the old post only after the new one is saved', async () => {
  store(POSTED)
  const { body } = await post('501')
  assert.deepEqual([body.menu.channelId, body.menu.messageId], ['501', '901'])
  assert.deepEqual(events, ['POST 501/901', 'save', 'DELETE 500/900'])
  assert.deepEqual(Object.keys(posts), ['501/901'])
})

test('a menu is moved even when its old post cannot be deleted', async () => {
  store(POSTED)
  refusals = { 'DELETE /channels/500/messages/900': 50001 }
  const { status, body } = await post('501')
  assert.deepEqual([status, body.menu.messageId], [200, '901'])
  assert.equal(docs[0].messageId, '901')
})

test('a post that cannot be saved is deleted, and the old one stays', async () => {
  for (const [failure, status, error] of [
    [{ matchedCount: 0 }, 409, CHANGED],
    [new mongoose.mongo.MongoNetworkError('down'), 503, UNAVAILABLE],
  ]) {
    docs = []
    posts = {}
    store(POSTED)
    mock.method(RoleMenu.collection, 'updateOne', async () => {
      if (failure instanceof Error) throw failure
      return failure
    })
    await refused(() => post('501'), status, error)
    assert.deepEqual(Object.keys(posts), ['500/900'])
  }
})

test('a menu without roles is not posted', async () => {
  store({ roles: [] })
  await refused(() => post('500'), 400, 'Add at least one role before posting this menu.')
  assert.deepEqual(posts, {})
})

test('channels the bot cannot post in are refused', async () => {
  store(POSTED)
  for (const [channelId, channel] of [
    ['502', '#Voice'],
    ['600', 'that channel'],
    ['999', 'that channel'],
    ['500/messages/900', 'that channel'],
    [['500'], 'that channel'],
    [{ $ne: null }, 'that channel'],
    [undefined, 'that channel'],
  ]) {
    await refused(() => post(channelId), 400, cannotPost(channel))
  }
  refusals = { 'GET /channels/501': 50001 }
  await refused(() => post('501'), 400, cannotPost('that channel'))
  for (const code of [50001, 50013, 10003]) {
    refusals = { 'POST /channels/501/messages': code }
    await refused(() => post('501'), 400, cannotPost('#roles'))
  }
  refusals = { 'POST /channels/501/messages': 50035 }
  await refused(() => post('501'), 400, BAD_EMOJI)
  refusals = { 'POST /channels/501/messages': new TypeError('fetch failed') }
  await refused(() => post('501'), 502)
  assert.deepEqual(events, [])
})

test('a post that lost its embed is deleted', async () => {
  store()
  const discord = globalThis.fetch
  mock.method(globalThis, 'fetch', async (url, options) => {
    const response = await discord(url, options)
    return options.method === 'POST' ? Response.json({ id: '901', embeds: [] }) : response
  })
  await refused(() => post('500'), 400, cannotPost('#games'))
  assert.deepEqual(posts, {})
})

test('deleting a menu also deletes its post, the menu first', async () => {
  store(POSTED)
  assert.deepEqual(await send({ action: 'delete', id: ID }), { status: 200, body: { success: true } })
  assert.deepEqual([docs, posts], [[], {}])
  assert.deepEqual(events, ['delete menu', 'DELETE 500/900'])
})

test('a menu is deleted even when its post cannot be', async () => {
  store(POSTED)
  refusals = { 'DELETE /channels/500/messages/900': 50001 }
  assert.equal((await send({ action: 'delete', id: ID })).status, 200)
  assert.deepEqual(docs, [])
})

test('unknown menus, menus of another server and IDs with an operator are not found', async () => {
  store({ guildId: OTHER_GUILD, ...POSTED })
  store({ _id: new mongoose.Types.ObjectId() })
  for (const id of [
    ID,
    '65f0000000000000000000ff',
    'abc',
    'twelve bytes',
    '',
    undefined,
    null,
    5,
    [ID],
    { $ne: 1 },
    { _bsontype: 'ObjectId' },
  ]) {
    await refused(() => save({}, { id }), 404, NO_MENU)
    await refused(() => send({ action: 'post', id, channelId: '500' }), 404, NO_MENU)
    await refused(() => send({ action: 'delete', id }), 404, NO_MENU)
  }
  assert.deepEqual(events, [])
})

test('unknown actions are refused', async () => {
  for (const body of [{}, undefined, { action: 'drop' }, { action: 'constructor' }, { action: null }]) {
    await refused(() => send(body), 400)
  }
})

test('only GET and POST are allowed', async () => {
  assert.equal((await request('DELETE', { action: 'delete', id: ID })).status, 405)
})

test('only users who can manage the server reach its menus', async () => {
  store()
  const calls = (options) => [
    () => request('GET', undefined, options),
    ...['create', 'save', 'post', 'delete'].map((action) => () => {
      const body = { action, id: ID, version: 0, channelId: '500', menu: FIELDS }
      return request('POST', body, options)
    }),
  ]
  for (const call of calls({ cookies: {} })) await refused(call, 401)
  for (const call of calls({ guildId: OTHER_GUILD })) await refused(call, 404)
  guild.permissions = '0'
  for (const call of calls()) await refused(call, 403)
  assert.deepEqual(events, [])
})

test('nothing is saved while Discord cannot confirm the roles', async () => {
  store()
  refusals = { [`GET /guilds/${GUILD}`]: new TypeError('fetch failed') }
  await refused(create, 502)
  await refused(() => save({ title: 'New' }), 502)
})

test('a database that is down is reported', async () => {
  mock.method(mongoose, 'connect', async () => {
    throw new mongoose.Error.MongooseServerSelectionError('down')
  })
  await refused(() => request('GET'), 503, UNAVAILABLE)
  await refused(create, 503, UNAVAILABLE)
})
