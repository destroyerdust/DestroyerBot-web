/**
 * How many ticket replies a person sent in one minute. In MongoDB, because each request can run in
 * another instance of the function.
 * @module models/ReplyCount
 */

import mongoose from 'mongoose';

const replyCountSchema = new mongoose.Schema({
  // User ID and minute
  _id: { type: String, required: true },
  count: { type: Number, default: 0 },
  deleteAt: { type: Date, required: true },
});

replyCountSchema.index({ deleteAt: 1 }, { expireAfterSeconds: 0 });

const ReplyCount = mongoose.model('ReplyCount', replyCountSchema);

export default ReplyCount;
