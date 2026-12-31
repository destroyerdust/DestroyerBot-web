import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import GuildSettings from '../models/GuildSettings.js'
import { loadGuildSettings, saveGuildSettings } from '../api/_lib/guildSettings.js'

const save = mock.method(GuildSettings, 'findOneAndUpdate', async () => new GuildSettings())
const written = async body => {
  await saveGuildSettings('1', body)
  return save.mock.calls.at(-1).arguments[1]
}

test('writes only the fields the dashboard edits', async () => {
  assert.deepEqual(
    await written({
      guildId: '2',
      $unset: { logs: 1 },
      prefix: '?',
      logs: { enabled: true, channelId: '9', messageUpdate: true },
    }),
    { $set: { prefix: '?', 'logs.channelId': '9' } }
  )
})

test('turning logging off clears the log channel', async () => {
  assert.deepEqual(await written({ logs: { enabled: false, channelId: '9' } }), {
    $set: { 'logs.channelId': null },
  })
})

test('logging reads as on when a channel is set, and off otherwise', async t => {
  const find = t.mock.method(GuildSettings, 'findOne', async () => null)
  assert.equal((await loadGuildSettings('1')).logs.enabled, false)
  find.mock.mockImplementation(async () => new GuildSettings({ logs: { channelId: '9' } }))
  assert.equal((await loadGuildSettings('1')).logs.enabled, true)
})
