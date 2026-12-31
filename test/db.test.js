import { after, beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import GuildCache from '../models/GuildCache.js'
import { connectToDatabase } from '../api/_lib/db.js'

const uri = process.env.TEST_MONGO_URI
const skip = uri ? false : 'set TEST_MONGO_URI to a throwaway MongoDB to run this'

beforeEach(() => {
  mock.restoreAll()
  for (const method of ['log', 'error']) mock.method(console, method, () => {})
})
after(() => mongoose.disconnect())

test('a failed connection is tried again by the next request', async () => {
  const connect = mock.method(mongoose, 'connect', async () => {
    throw new Error('down')
  })
  await assert.rejects(connectToDatabase(), /down/)
  await assert.rejects(connectToDatabase(), /down/)
  assert.equal(connect.mock.callCount(), 2)
})

test('requests that arrive together on a cold start can all read', { skip }, async () => {
  const url = new URL(uri)
  url.pathname = '/destroyerbot_web_db_test'
  process.env.MONGODB_URI = url.href
  const read = async () => {
    await connectToDatabase()
    return GuildCache.findOne({ tokenHash: 'nobody' })
  }
  assert.deepEqual(await Promise.all([read(), read(), read()]), [null, null, null])
})
