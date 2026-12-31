import listGuilds from '../../api/guilds/index.js'
import getGuild from '../../api/guilds/[guildId]/index.js'
import getChannels from '../../api/guilds/[guildId]/channels.js'
import getRoles from '../../api/guilds/[guildId]/roles.js'
import saveSettings from '../../api/guilds/[guildId]/settings.js'
import roleMenus from '../../api/guilds/[guildId]/rolemenus.js'
import leaderboard from '../../api/guilds/[guildId]/leaderboard.js'

const HANDLERS = {
  channels: getChannels,
  roles: getRoles,
  settings: saveSettings,
  rolemenus: roleMenus,
  leaderboard,
}

/**
 * Sends a request to /api/guilds followed by `path`, for example '/100/channels'.
 * `query` is what the function gets as req.query.
 */
export async function requestGuilds(method, path, { query, body, cookies = {}, headers = {} } = {}) {
  const [, guildId, resource] = path.split('/')
  const handler = resource ? HANDLERS[resource] : guildId ? getGuild : listGuilds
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
    end() {},
  }
  await handler({ method, headers, cookies, query: { guildId, ...query }, body }, res)
  return result
}
