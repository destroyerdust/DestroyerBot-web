/**
 * Work for the bot, which checks for due jobs every 30 seconds and deletes them when they are done.
 * Keep the fields and the index the same as in the bot's models/ScheduledJob.js.
 * @module models/ScheduledJob
 */

import mongoose from 'mongoose';

const scheduledJobSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    guildId: { type: String, required: true },
    runAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['waiting', 'pending', 'running', 'failed'],
      default: 'pending',
    },
    attempts: { type: Number, default: 0 },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

scheduledJobSchema.index({ status: 1, runAt: 1 }, { name: 'due_jobs' });

const ScheduledJob = mongoose.model('ScheduledJob', scheduledJobSchema);

export default ScheduledJob;
