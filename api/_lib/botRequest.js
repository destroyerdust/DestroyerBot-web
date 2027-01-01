/**
 * Asks the bot to change something. The dashboard leaves a request on the document and adds a job
 * that wakes the bot. The bot clears the request in the same update that does it.
 * @module api/_lib/botRequest
 */

import { randomUUID } from 'node:crypto';
import ScheduledJob from '../../models/ScheduledJob.js';
import { UserError } from './userError.js';

// A request that is older got lost, so another one may replace it
const REQUEST_TIMEOUT = 5 * 60_000;

const oldestPending = () => new Date(Date.now() - REQUEST_TIMEOUT);

export const stillWorking = () =>
  new UserError('Still working on the last change. Try again in a moment.', 409);

/** Makes a request with an ID, so that undoing it can't remove a newer one. */
export const createRequest = fields => ({ id: randomUUID(), ...fields, requestedAt: new Date() });

/** Adds the job that has the bot read the request. */
export const wakeBot = job => ScheduledJob.create({ ...job, runAt: new Date() });

/**
 * Leaves a request on a document. One update checks and stores it, so two requests can't both pass.
 *
 * @param {import('mongoose').Model} Model
 * @param {Object} filter - Finds the document, if its state allows the request
 * @param {Object} fields - What to ask
 * @param {{type: string, guildId: string, data: Object}} job - Wakes the bot
 * @returns {Promise<boolean>} False if nothing matches the filter, or another request is pending
 */
export async function sendRequest(Model, filter, fields, job) {
  const request = createRequest(fields);
  const stored = await Model.findOneAndUpdate(
    {
      ...filter,
      $or: [{ request: null }, { 'request.requestedAt': { $lt: oldestPending() } }],
    },
    { $set: { request, problem: null } }
  );
  if (!stored) return false;

  try {
    await wakeBot(job);
  } catch (error) {
    await Model.updateOne(
      { _id: stored._id, 'request.id': request.id },
      { $set: { request: null } }
    );
    throw error;
  }
  return true;
}

/**
 * Describes the request of a document for the page.
 *
 * @param {{request: Object|null, problem: string|null}} doc
 * @returns {{pendingAction: string|null, isLate: boolean, problem: string|null}} isLate is true if
 *   the bot did not do it in time. Then another request may replace it
 */
export function describeRequest({ request, problem }) {
  const isLate = request?.requestedAt < oldestPending();
  return {
    pendingAction: isLate ? null : (request?.action ?? null),
    isLate,
    problem: isLate ? 'The bot has not done this yet. It may be offline.' : problem,
  };
}
