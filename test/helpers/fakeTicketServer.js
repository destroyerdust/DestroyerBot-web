import { mock } from 'node:test'
import GuildSettings from '../../models/GuildSettings.js'

export const BOT = '5000'
export const OPENER = '11'
/** Who is behind each token. Roles are in `server.members`, which tests can change */
const USERS = { owner: '1', boss: '2', helper: '3', mod: '4', member: OPENER, stranger: '6', nobody: '7' }
const TOKENS = new Map(Object.entries(USERS).map(([token, id]) => [`Bearer ${token}`, id]))

// A new server for each test, because the API remembers roles for a minute
let lastGuild = 1000

const user = (id, name) => ({ id, username: `user${id}`, global_name: name, avatar: null })
export const author = user

/**
 * Fakes Discord for two servers with tickets. Needs a connected database without guild settings.
 * In `server.guildId`, 'owner' owns the server, 'boss' has a role with Manage Server, 'helper' is
 * staff for Support, 'mod' for Reports, and 'member' has no role. 'stranger' has all of that in
 * `server.otherId` only, and 'nobody' is in neither.
 *
 * @returns {Promise<Object>} The server. `answers` maps 'GET /path' to another answer of Discord: a
 *   body, a Response or a function that gets the request body. `calls` has every request
 */
export async function fakeTicketServer() {
  const guildId = String((lastGuild += 1000))
  const otherId = String(lastGuild + 1)
  const role = (id, name, permissions = '0') => ({ id, name, position: 1, permissions })
  const member = (id, nick, roles) => ({
    user: user(id, `Global ${id}`),
    nick,
    roles,
    joined_at: '2024-05-06T07:08:09Z',
  })
  const server = {
    guildId,
    otherId,
    calls: [],
    answers: {},
    roles: [
      role(guildId, '@everyone'),
      role('91', 'Helpers'),
      role('92', 'Mods'),
      role('93', 'Managers', String(0x20)),
    ],
    members: {
      1: member('1', 'Olga', []),
      2: member('2', 'Bo', ['93']),
      3: member('3', 'Alex', ['91']),
      4: member('4', 'Mo', ['92']),
      [OPENER]: member(OPENER, 'Ann', []),
    },
  }
  const types = [
    { id: 'aaa111', name: 'Support', staffRoleIds: ['91'] },
    { id: 'bbb222', name: 'Reports', staffRoleIds: ['92', '999'] },
  ]
  await GuildSettings.create({ guildId, tickets: { types } })
  await GuildSettings.create({ guildId: otherId, tickets: { types } })

  const find = (authorization, path) => {
    const userId = TOKENS.get(authorization)
    if (path === '/users/@me/guilds' && userId) {
      const permissions = { 1: '8', 2: '32' }[userId] ?? '0'
      const own = server.members[userId] && { id: guildId, name: 'Fans', permissions }
      const other = userId === USERS.stranger && { id: otherId, name: 'Other', permissions: '32' }
      return [own, other].filter(Boolean)
    }
    if (path === '/users/@me' && userId) return user(userId, `Global ${userId}`)
    if (authorization !== 'Bot bot-token') return Response.json({}, { status: 401 })
    if (path === '/users/@me') return user(BOT, 'DestroyerBot')
    if (path === `/guilds/${guildId}`) {
      return { id: guildId, name: 'Fans', icon: 'abc', owner_id: USERS.owner, roles: server.roles }
    }
    if (path === `/guilds/${otherId}`) {
      return { id: otherId, name: 'Other', icon: null, owner_id: USERS.stranger, roles: [] }
    }
    const [, place, id] = path.match(/^\/guilds\/(\d+)\/members\/(\d+)$/) ?? []
    const found = place === guildId ? server.members[id] : place === otherId && id === '6' && member('6', 'Sly', [])
    if (found) return found
    return Response.json({ code: id ? 10007 : 10003 }, { status: 404 })
  }
  mock.method(globalThis, 'fetch', async (url, { method = 'GET', headers, body }) => {
    const path = url.replace(/^https:\/\/discord\.com\/api(\/v10)?/, '')
    const sent = body && JSON.parse(body)
    server.calls.push({ method, path, ...(sent && { body: sent }) })
    let answer = server.answers[`${method} ${path}`] ?? find(headers.Authorization, path)
    if (typeof answer === 'function') answer = await answer(sent)
    return answer instanceof Response ? answer : Response.json(answer)
  })
  return server
}

/** What Discord answers when there were too many requests. */
export const rateLimited = (seconds = 30) =>
  Response.json({ retry_after: seconds }, { status: 429 })
