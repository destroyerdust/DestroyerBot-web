import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import login from '../api/auth/login.js'
import logout from '../api/auth/logout.js'
import discordCallback from '../api/auth/discord.js'
import health from '../api/health.js'

const EVIL = 'https://evil.example'

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'warn', 'error']) mock.method(console, method, () => {})
  process.env.DISCORD_CLIENT_ID = 'client-id'
  process.env.DISCORD_CLIENT_SECRET = 'client-secret'
  process.env.DISCORD_REDIRECT_URI = 'https://bot.example/api/auth/discord'
  mock.method(globalThis, 'fetch', async (url) =>
    Response.json(url.endsWith('/oauth2/token') ? { access_token: 'token' } : { id: '1' })
  )
})

async function request(handler, { method = 'GET', query = {}, cookies = {}, headers = {} } = {}) {
  const result = { headers: {} }
  const res = {
    setHeader(name, value) {
      result.headers[name.toLowerCase()] = value
    },
    status(code) {
      result.status = code
      return this
    },
    json(value) {
      result.body = value
      return this
    },
    redirect(url) {
      result.location = url
    },
    end() {},
  }
  await handler({ method, query, cookies, headers }, res)
  return result
}

const setCookies = (response) => [response.headers['set-cookie'] ?? []].flat()

test('login sends a new random state to Discord and stores it in a protected cookie', async () => {
  const states = []
  for (let i = 0; i < 2; i++) {
    const response = await request(login)
    const url = new URL(response.location)
    assert.equal(url.origin + url.pathname, 'https://discord.com/oauth2/authorize')
    assert.equal(url.searchParams.get('client_id'), 'client-id')
    assert.equal(url.searchParams.get('redirect_uri'), process.env.DISCORD_REDIRECT_URI)
    assert.equal(url.searchParams.get('scope'), 'identify email guilds')
    // Discord asks returning users to approve again unless this is none
    assert.equal(url.searchParams.get('prompt'), 'none')

    const state = url.searchParams.get('state')
    const [cookie] = setCookies(response)
    assert.match(state, /^[0-9a-f]{64}$/)
    assert.ok(cookie.startsWith(`oauth_state=${state};`))
    assert.match(cookie, /; HttpOnly; Secure; SameSite=Lax/)
    states.push(state)
  }
  assert.notEqual(states[0], states[1])
})

for (const [name, state, cookie] of [
  ['no state or cookie', undefined, undefined],
  ['a state but no cookie', 'abc', undefined],
  ['a different state', 'abc', 'xyz'],
  ['empty values', '', ''],
]) {
  test(`the login callback rejects ${name} before contacting Discord`, async () => {
    const response = await request(discordCallback, {
      query: { code: 'code', state },
      cookies: { oauth_state: cookie },
    })
    assert.equal(response.status, 400)
    assert.deepEqual(setCookies(response), [])
    assert.equal(fetch.mock.callCount(), 0)
  })
}

test('a completed login sets Secure cookies, uses up the state and stays on this site', async () => {
  const response = await request(discordCallback, {
    query: { code: 'code', state: EVIL },
    cookies: { oauth_state: EVIL },
    headers: { referer: `${EVIL}/` },
  })
  assert.equal(response.location, '/dashboard')
  const cookies = setCookies(response)
  assert.ok(cookies.some((cookie) => cookie.startsWith('discord_token=token;')))
  assert.ok(cookies.some((cookie) => /^oauth_state=;.*Max-Age=0/.test(cookie)))
  for (const cookie of cookies) assert.match(cookie, /; Secure/)
})

for (const [name, query] of [
  ['was cancelled', { error: 'access_denied', error_description: 'The resource owner denied it' }],
  ['failed at Discord', { error: EVIL, error_description: EVIL, state: EVIL }],
]) {
  test(`a login that ${name} returns to the site without repeating the address`, async () => {
    const response = await request(discordCallback, { query })
    assert.equal(response.location, '/?login=failed')
    assert.equal(response.body, undefined)
    assert.deepEqual(setCookies(response), [])
    assert.equal(fetch.mock.callCount(), 0)
  })
}

test('logout stays on this site and clears Secure cookies', async () => {
  const response = await request(logout, { headers: { origin: EVIL, referer: `${EVIL}/` } })
  assert.equal(response.location, '/')
  for (const cookie of setCookies(response)) assert.match(cookie, /; Secure.*Max-Age=0/)
})

test('only known origins get CORS access', async () => {
  for (const origin of [EVIL, undefined]) {
    const { headers } = await request(health, { headers: { origin } })
    assert.equal(headers['access-control-allow-origin'], undefined)
    assert.equal(headers['access-control-allow-credentials'], undefined)
  }
  const { headers } = await request(health, { headers: { origin: 'http://localhost:5173' } })
  assert.equal(headers['access-control-allow-origin'], 'http://localhost:5173')
})
