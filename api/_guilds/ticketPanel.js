/**
 * @module api/_guilds/ticketPanel
 */

import ScheduledJob from '../../models/ScheduledJob.js';
import { loadGuildSettings } from '../_lib/guildSettings.js';
import { ADD_A_TYPE } from '../_lib/tickets.js';
import { UserError } from '../_lib/userError.js';

const JOB_TYPE = 'ticket-panel';
// The bot looks for work every 5 seconds
const JOB_TIMEOUT = 5 * 60_000;

/** Has the bot post, move, change or delete the panel, so that it matches the settings. */
export const requestPanel = guildId =>
  ScheduledJob.create({ type: JOB_TYPE, guildId, runAt: new Date() });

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
  const isLate = Boolean(job) && Date.now() - job.createdAt > JOB_TIMEOUT;
  const isPending = Boolean(job) && !isLate;
  return {
    channelId: tickets.panelPostedChannelId,
    messageId: tickets.panelMessageId,
    isPending,
    isLate,
    problem: isLate
      ? 'The bot has not done this yet. It may be offline.'
      : isPending
        ? null
        : tickets.panelProblem,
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
