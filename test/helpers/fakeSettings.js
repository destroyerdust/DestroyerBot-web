import { mock } from 'node:test'
import mongoose from 'mongoose'
import GuildCache from '../../models/GuildCache.js'
import GuildSettings from '../../models/GuildSettings.js'

export const GUILD = '100'

const { BSON } = mongoose.mongo
const toStored = (value) => BSON.deserialize(BSON.serialize({ value })).value
const role = (id, position, extra) => ({ id, name: `role ${id}`, position, permissions: '0', ...extra })

/**
 * Fakes MongoDB and Discord for the settings of one server. Call it before each test.
 * The user 'admin' has role 6 and the bot has role 10.
 *
 * @returns {{stored: Object, discord: Object}} The settings in the database, and Discord's answer to
 *   each request. Both can be changed
 */
export function fakeSettings() {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  process.env.BOT_TOKEN = 'bot-token'
  const fakes = { stored: { guildId: GUILD } }
  mock.method(mongoose, 'connect', async () => mongoose)
  mock.method(GuildCache, 'findOne', async () => null)
  mock.method(GuildCache, 'findOneAndUpdate', async () => null)
  mock.method(GuildSettings.collection, 'findOne', async () => structuredClone(fakes.stored))
  mock.method(GuildSettings.collection, 'findOneAndUpdate', async (filter, { $set }) => {
    for (const [path, value] of Object.entries(toStored($set))) {
      const [section, field] = path.split('.')
      if (field) fakes.stored[section] = { ...fakes.stored[section], [field]: value }
      else fakes.stored[section] = value
    }
    return structuredClone(fakes.stored)
  })

  fakes.discord = {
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
    return Response.json(fakes.discord[key] ?? {}, { status: fakes.discord[key] ? 200 : 403 })
  })
  return fakes
}
