import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parseStreamer } from '../src/utils/streamerNames.js'

// The bot has the same file, so both read a name or link in the same way
const cases = JSON.parse(
  await readFile(new URL('./fixtures/streamerNames.json', import.meta.url), 'utf8')
)

test('reads names and links like the bot', () => {
  for (const { platform, input, name } of cases) {
    assert.equal(parseStreamer(platform, input), name, `${platform}: ${input}`)
    // The settings store this form, so reading it again must not change it
    if (name) assert.equal(parseStreamer(platform, name), name)
  }
})
