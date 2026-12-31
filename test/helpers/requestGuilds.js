import guilds from '../../api/guilds.js'

/**
 * Sends a request to /api/guilds followed by `path`, for example '/100/channels'.
 * `query` is what the function gets as req.query.
 */
export async function requestGuilds(
  method,
  path,
  { handler = guilds, query = {}, body, cookies = {}, headers = {} } = {}
) {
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
  await handler({ method, url: `/api/guilds${path}`, headers, cookies, query, body }, res)
  return result
}
