/**
 * @module api/_guilds/ticketPanel
 */

import ScheduledJob from '../../models/ScheduledJob.js';
import { describeRequest, wakeBot } from '../_lib/botRequest.js';
import { loadGuildSettings } from '../_lib/guildSettings.js';
import { ADD_A_TYPE } from '../_lib/tickets.js';
import { UserError } from '../_lib/userError.js';

const JOB_TYPE = 'ticket-panel';
// What the message shows, and where it is
const PANEL_FIELDS = ['types', 'panelChannelId', 'panelTitle', 'panelDescription'];

/** Has the bot post, move, change or delete the panel, so that it matches the settings. */
const requestPanel = guildId => wakeBot({ type: JOB_TYPE, guildId });

/**
 * Keeps the panel up to date after a save.
 *
 * @param {Object} settings - Every setting after the save
 * @param {Object} [changes] - The ticket fields that were saved
 */
export async function updatePanel({ guildId, tickets }, changes) {
  const hasPanel = tickets.panelChannelId !== null || tickets.panelMessageId !== null;
  if (hasPanel && PANEL_FIELDS.some(field => changes?.[field] !== undefined)) {
    await requestPanel(guildId);
  }
}

/**
 * GET /api/guilds/:guildId/ticket-panel tells whether the message that members click is posted.
 *
 * Response: { channelId, messageId, isPending, isLate, problem }
 * - channelId and messageId are where the message is now, or null
 * - isPending is true until the bot has done the last request, or until it is late
 * - isLate is true when the bot has not done it for 5 minutes. It may still do it later
 * - problem says why the bot could not do it, or is null
 */
export async function getPanel(req, { guildId }) {
  const [{ tickets }, job] = await Promise.all([
    loadGuildSettings(guildId),
    ScheduledJob.findOne({
      guildId,
      type: JOB_TYPE,
      status: { $in: ['pending', 'running'] },
    }).sort({ createdAt: -1 }),
  ]);
  const { isLate, problem } = describeRequest({
    request: job && { requestedAt: job.createdAt },
    problem: tickets.panelProblem,
  });
  const isPending = Boolean(job) && !isLate;
  return {
    channelId: tickets.panelPostedChannelId,
    messageId: tickets.panelMessageId,
    isPending,
    isLate,
    problem: isPending ? null : problem,
  };
}

/**
 * POST /api/guilds/:guildId/ticket-panel asks the bot to post the panel, for example again after
 * someone deleted it. Saving a change of the panel asks for this too.
 *
 * Response: { success: true }
 *
 * Error Responses: 400 no channel or no ticket type is saved
 */
export async function postPanel(req, { guildId }) {
  const { tickets } = await loadGuildSettings(guildId);
  if (!tickets.panelChannelId) {
    throw new UserError('Pick a channel for the panel and save your settings first.');
  }
  if (tickets.types.length === 0) throw new UserError(ADD_A_TYPE);
  await requestPanel(guildId);
  return { success: true };
}
