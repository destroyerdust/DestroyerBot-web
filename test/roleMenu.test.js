import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { renderMenu } from '../api/_lib/roleMenu.js'

const messages = JSON.parse(readFileSync(new URL('./fixtures/roleMenuMessages.json', import.meta.url)))

for (const { name, menu, message } of messages) {
  test(`the post is the same as the bot's: ${name}`, () => {
    assert.deepEqual(renderMenu(menu), message)
  })
}
