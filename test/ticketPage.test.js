import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { mergeMessages } from '../src/utils/ticketMessages.js'

const render = async props => {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
    logLevel: 'error',
  })
  try {
    const { default: TicketMessage } = await vite.ssrLoadModule(
      '/src/components/ui/TicketMessage.vue'
    )
    return await renderToString(createSSRApp(TicketMessage, props))
  } finally {
    await vite.close()
  }
}

test('HTML in a message, a name, a form answer or a file name is shown as text', async () => {
  const attack = '<img src=x onerror=alert(1)><script>alert(1)</script>'
  const html = await render({
    message: {
      id: '1',
      name: attack,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      time: '2026-12-31T10:00:00Z',
      isEdited: false,
      isStaff: false,
      content: attack,
      embeds: [attack],
      files: [
        { name: attack, url: 'https://cdn.discordapp.com/a' },
        { name: attack, url: null },
      ],
      note: attack,
    },
  })
  assert.ok(html.includes('alert(1)&gt;&lt;script&gt;'))
  assert.ok(!html.includes('<script'))
  assert.equal(html.split('<img').length - 1, 1, 'only the avatar')
  assert.equal(html.split('<a ').length - 1, 1, 'a file without a safe address is no link')
  assert.match(html, /<a [^>]*rel="noopener noreferrer"/)
})

const ids = ({ messages, hasOlder }) => [messages.map(({ id }) => id).join(), hasOlder]
const messages = (...list) => list.map(id => ({ id: String(id) }))
const shown = (hasOlder, ...list) => ({ messages: messages(...list), hasOlder })

test('new messages come after the ones on screen, also older ones that were loaded', () => {
  assert.deepEqual(ids(mergeMessages(null, shown(true, 5, 6))), ['5,6', true])
  const withOlder = mergeMessages(shown(false, 1, 2, 5, 6), shown(true, 5, 6, 7))
  assert.deepEqual(ids(withOlder), ['1,2,5,6,7', false])
  // IDs are too long for a number, and compare wrong as text
  const long = ['999999999999999999', '1000000000000000001', '1000000000000000002']
  const merged = mergeMessages(shown(true, long[0], long[1]), shown(true, long[1], long[2]))
  assert.deepEqual(ids(merged), [long.join(), true])
})

test('deleted and edited messages change on screen', () => {
  const edited = { messages: [{ id: '5' }, { id: '7', content: 'new' }], hasOlder: true }
  const merged = mergeMessages(shown(true, 4, 5, 6, 7), edited)
  assert.deepEqual(ids(merged), ['4,5,7', true])
  assert.equal(merged.messages.at(-1).content, 'new')
  assert.deepEqual(ids(mergeMessages(shown(false, 1, 2, 3), shown(false, 2, 3))), ['2,3', false])
})

test('after a long break there is no silent gap', () => {
  const merged = mergeMessages(shown(false, 1, 2, 3), shown(true, 8, 9))
  assert.deepEqual(ids(merged), ['8,9', true])
})
