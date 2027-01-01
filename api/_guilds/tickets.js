/**
 * @module api/_guilds/tickets
 */

import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import ReplyCount from '../../models/ReplyCount.js';
import ScheduledJob from '../../models/ScheduledJob.js';
import Ticket from '../../models/Ticket.js';
import { callDiscord, searchMembers, toMember } from '../_lib/discord.js';
import { isId } from '../_lib/leveling.js';
import { DISCORD_BUSY, getBotId, visibleTickets } from '../_lib/ticketAccess.js';
import { getReplyPrefix, toPageMessages } from '../_lib/ticketMessages.js';
import { UserError } from '../_lib/userError.js';

const PAGE_SIZE = 25;
const MESSAGES = 50;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_REASON_LENGTH = 500;
const MAX_REPLIES = 10;
const MINUTE = 60_000;
// A request that is older got lost, so another one may replace it
const REQUEST_TIMEOUT = 5 * MINUTE;

const UNKNOWN_CHANNEL = 10003;
const MISSING_ACCESS = 50001;
const MISSING_PERMISSIONS = 50013;

// Must match the bot's utils/ticket.js
const CLOSED = 'This ticket is closed. Reopen it first.';
const CANT_REMOVE_OPENER = "You can't remove the person who opened the ticket.";

const THREAD_DELETED = 'The thread of this ticket was deleted in Discord.';
const ASK_AN_ADMIN = 'Ask an admin to check my permissions.';

const oldestPending = () => new Date(Date.now() - REQUEST_TIMEOUT);

/** Finds a ticket that the user may see. The others look like tickets that don't exist. */
async function findTicket(access, id) {
  // The body is JSON, so an ID can be an object with a query operator
  const isTicketId = typeof id === 'string' && mongoose.isObjectIdOrHexString(id);
  const filter = isTicketId && { _id: id, ...visibleTickets(access.guildId, access) };
  const ticket = filter && (await Ticket.findOne(filter).lean());
  if (!ticket) throw new UserError("That ticket doesn't exist.", 404);
  return { filter, ticket };
}

function toResponse(ticket) {
  const isLost = ticket.request?.requestedAt < oldestPending();
  return {
    id: String(ticket._id),
    number: ticket.number,
    typeName: ticket.typeName,
    threadId: ticket.threadId,
    subject: ticket.subject,
    openerId: ticket.openerId,
    openerName: ticket.openerName,
    status: ticket.status,
    waitingOn: ticket.waitingOn,
    claimedBy: ticket.claimedBy,
    lastActivityAt: ticket.lastActivityAt,
    closedAt: ticket.closedAt,
    closedBy: ticket.closedBy?.name ?? null,
    closeReason: ticket.closeReason,
    pendingAction: isLost ? null : (ticket.request?.action ?? null),
    problem: isLost ? 'The bot has not done this yet. It may be offline.' : ticket.problem,
  };
}

/** Explains a failed request to Discord. The error has no message text in it, so it can be logged. */
function explain(error, message) {
  if (error.status === 429) return new UserError(DISCORD_BUSY, 429);
  console.error('Error asking Discord about a ticket:', error);
  return new UserError(message, 502);
}

async function listTickets({ status, type, claimed, page }, access) {
  const isClosed = status === 'closed';
  const filter = {
    $and: [
      visibleTickets(access.guildId, access),
      typeof type === 'string' && type !== '' ? { typeId: type } : {},
      claimed === 'me' ? { 'claimedBy.id': access.me.id } : {},
    ],
    status: isClosed ? 'closed' : 'open',
  };
  const pages = Math.max(1, Math.ceil((await Ticket.countDocuments(filter)) / PAGE_SIZE));
  const asked = typeof page === 'string' && /^\d{1,6}$/.test(page) ? Number(page) : 1;
  const shown = Math.min(Math.max(asked, 1), pages);
  const tickets = await Ticket.find(filter)
    // 'staff' comes after 'member' in the alphabet
    .sort(isClosed ? { closedAt: -1 } : { waitingOn: -1, lastActivityAt: 1 })
    .skip((shown - 1) * PAGE_SIZE)
    .limit(PAGE_SIZE)
    .lean();
  const { guild, me, canManage, types } = access;
  return {
    tickets: tickets.map(toResponse),
    page: shown,
    pages,
    types: types.map(({ id, name }) => ({ id, name })),
    canManage,
    me,
    guild: {
      id: guild.id,
      name: guild.name,
      icon: guild.icon,
      owner: guild.ownerId === me.id,
    },
  };
}

async function loadMessages(threadId, before) {
  const query = new URLSearchParams({ limit: MESSAGES, ...(before && { before }) });
  const cantRead = `I can't read this ticket. ${ASK_AN_ADMIN}`;
  try {
    const [messages, botId] = await Promise.all([
      callDiscord('GET', `/channels/${threadId}/messages?${query}`),
      getBotId(),
    ]);
    // Without Read Message History, Discord sends an empty list. A ticket always has a first message
    const isHidden = messages.length === 0 && !before;
    return { messages, botId, problem: isHidden ? cantRead : null };
  } catch (error) {
    if (error.code === UNKNOWN_CHANNEL) return { messages: [], problem: THREAD_DELETED };
    if (error.code === MISSING_ACCESS) return { messages: [], problem: cantRead };
    throw explain(error, 'Could not load the messages from Discord. Try again later.');
  }
}

async function getConversation(ticket, before, { guild, me }) {
  const { messages, botId, problem } = await loadMessages(
    ticket.threadId,
    isId(before) ? before : null
  );
  return {
    ticket: toResponse(ticket),
    messages: toPageMessages(messages, { guild, ticket, botId }),
    hasOlder: messages.length === MESSAGES,
    messagesProblem: problem,
    maxReplyLength: MAX_MESSAGE_LENGTH - getReplyPrefix(me.name).length,
  };
}

const toPerson = ({ userId, name, username, avatarUrl }) => ({
  id: userId,
  name,
  username,
  avatarUrl,
});

async function getPeople(guildId, { threadId }) {
  try {
    // shortcut: the first 100 people. Ask for more pages if a ticket ever has more
    const [people, botId] = await Promise.all([
      callDiscord('GET', `/channels/${threadId}/thread-members?with_member=true&limit=100`),
      getBotId(),
    ]);
    return {
      people: people
        .filter(({ user_id: userId }) => userId !== botId)
        .map(({ member }) => toPerson(toMember(guildId, member))),
    };
  } catch (error) {
    throw explain(error, 'Could not load the people from Discord. Try again later.');
  }
}

async function findPeople(guildId, text) {
  const name = typeof text === 'string' ? text.trim() : '';
  if (!name || name.length > 100) throw new UserError('Type up to 100 characters of a name.');
  try {
    return { people: (await searchMembers(guildId, name)).map(toPerson) };
  } catch (error) {
    throw explain(error, 'Could not search the members in Discord. Try again later.');
  }
}

/**
 * GET /api/guilds/:guildId/tickets returns what the ticket inbox shows. Only tickets of the types
 * that the user is staff for, or all of them with Manage Server.
 * Environment Variables: BOT_TOKEN
 *
 * Without an ID it lists the tickets, 25 per page. Open ones that wait on staff come first, then the
 * ones that wait the longest. Closed ones start with the last that closed.
 * Query: status=open|closed (default open), type=<type ID>, claimed=me, page
 * Response: { tickets, page, pages, types: [{ id, name }], canManage, me: { id, name }, guild: { id,
 * name, icon, owner } }. A ticket is { id, number, typeName, threadId, subject, openerId, openerName,
 * status, waitingOn, claimedBy, lastActivityAt, closedAt, closedBy, closeReason, pendingAction, problem }
 * - pendingAction is what the bot still has to do: an action below, or null
 * - problem says why the last request was not done, or is null
 *
 * With id=<ticket ID>:
 * - { ticket, messages, hasOlder, messagesProblem, maxReplyLength } with the last 50 messages, or the
 *   50 before the message in `before`. toPageMessages describes a message. messagesProblem says why
 *   there are none, or is null
 * - with people=1 { people: [{ id, name, username, avatarUrl }] }, the people in the thread
 * - with search=<start of a name> { people }, up to 25 members who can be added
 *
 * Error Responses: 403 not staff, 404 no such ticket, or not for this user, 429 Discord is busy,
 * 502 Discord did not answer
 */
export async function getTickets({ query }, access) {
  const { id, before, people, search } = query;
  if (id === undefined) return listTickets(query, access);
  const { ticket } = await findTicket(access, id);
  if (search !== undefined) return findPeople(access.guildId, search);
  if (people !== undefined) return getPeople(access.guildId, ticket);
  return getConversation(ticket, before, access);
}

/** Counts a reply, or refuses it. One update per reply, so that simultaneous ones all count. */
async function countReply(userId) {
  const minute = Math.floor(Date.now() / MINUTE);
  const { count } = await ReplyCount.findOneAndUpdate(
    { _id: `${userId}/${minute}` },
    { $inc: { count: 1 }, $setOnInsert: { deleteAt: new Date((minute + 2) * MINUTE) } },
    { upsert: true, returnDocument: 'after' }
  );
  if (count > MAX_REPLIES) {
    throw new UserError('You can send 10 replies a minute. Wait a moment and try again.', 429);
  }
}

async function postMessage({ threadId, openerId }, content) {
  try {
    return await callDiscord('POST', `/channels/${threadId}/messages`, {
      content,
      allowed_mentions: { parse: [], users: [openerId] },
    });
  } catch (error) {
    if (error.code === UNKNOWN_CHANNEL) throw new UserError(THREAD_DELETED, 409);
    if ([MISSING_ACCESS, MISSING_PERMISSIONS].includes(error.code)) {
      throw new UserError(`I can't write in this ticket. ${ASK_AN_ADMIN}`, 409);
    }
    throw explain(error, 'Discord did not accept the reply. Try again.');
  }
}

async function reply(access, { id, content }) {
  const { guild, me } = access;
  const { filter, ticket } = await findTicket(access, id);
  if (ticket.status !== 'open') {
    throw new UserError('This ticket is closed. Reopen it to reply.', 409);
  }
  const text = typeof content === 'string' ? content.trim() : '';
  if (!text) throw new UserError('Write a reply first.');
  const prefix = getReplyPrefix(me.name);
  const max = MAX_MESSAGE_LENGTH - prefix.length;
  if (text.length > max) {
    throw new UserError(`A reply can be up to ${max.toLocaleString('en-US')} characters.`);
  }
  await countReply(me.id);
  const message = await postMessage(ticket, prefix + text);

  try {
    await Ticket.updateOne(
      { ...filter, status: 'open' },
      {
        $max: { lastActivityAt: new Date() },
        // Like in the bot, whoever opened the ticket is never staff in it
        $set: { waitingOn: me.id === ticket.openerId ? 'staff' : 'member', warnedAt: null },
      }
    );
  } catch (error) {
    // The reply is in Discord already, and an error would make the user send it again
    console.error('Error saving the activity of a ticket:', error);
  }
  const [sent] = toPageMessages([message], { guild, ticket, botId: message.author.id });
  return { message: sent };
}

async function explainRefusal(access, id, action) {
  const { ticket } = await findTicket(access, id);
  const { claimedBy, request, status } = ticket;
  const refuse = message => new UserError(message, 409);
  if (action === 'reopen') {
    if (status === 'open') return refuse('This ticket is already open.');
  } else if (status === 'closed') {
    return refuse(action === 'close' ? 'This ticket is already closed.' : CLOSED);
  }
  if (action === 'unclaim' && !claimedBy) return refuse('Nobody has claimed this.');
  // The bot has not done the claim of the first person yet, but the second one is still too late
  const claimer = claimedBy ?? (request?.action === 'claim' ? request.by : null);
  if (action === 'claim' && claimer) {
    return refuse(`${claimer.id === access.me.id ? 'You' : claimer.name} already claimed this.`);
  }
  return refuse('Still working on the last change. Try again in a moment.');
}

// What a ticket must be like for an action of the bot
const WHEN = {
  claim: { status: 'open', claimedBy: null },
  unclaim: { status: 'open', claimedBy: { $ne: null } },
  close: { status: 'open' },
  reopen: { status: 'closed' },
  add: { status: 'open' },
  remove: { status: 'open' },
};

/** Leaves a change for the bot. One update checks and stores it, so two requests can't both pass. */
async function sendRequest(access, { action, id, reason = '', userId = null }) {
  const { guildId, me } = access;
  const { filter, ticket } = await findTicket(access, id);
  if (action === 'close' && typeof reason !== 'string') {
    throw new UserError('The reason is not valid.');
  }
  if (action === 'close' && reason.trim().length > MAX_REASON_LENGTH) {
    throw new UserError('The reason can be up to 500 characters.');
  }
  const isAboutPerson = action === 'add' || action === 'remove';
  if (isAboutPerson && !isId(userId)) throw new UserError('Pick a person first.');
  if (action === 'remove' && userId === ticket.openerId) throw new UserError(CANT_REMOVE_OPENER);

  const request = {
    id: randomUUID(),
    action,
    by: me,
    reason: action === 'close' ? reason.trim() : '',
    userId: isAboutPerson ? userId : null,
    requestedAt: new Date(),
  };
  const stored = await Ticket.findOneAndUpdate(
    {
      ...filter,
      ...WHEN[action],
      $or: [{ request: null }, { 'request.requestedAt': { $lt: oldestPending() } }],
    },
    { $set: { request, problem: null } }
  );
  if (!stored) throw await explainRefusal(access, id, action);

  try {
    await ScheduledJob.create({
      type: 'ticket-request',
      guildId,
      runAt: new Date(),
      data: { ticketId: id },
    });
  } catch (error) {
    await Ticket.updateOne({ ...filter, 'request.id': request.id }, { $set: { request: null } });
    throw error;
  }
  return { success: true };
}

/**
 * POST /api/guilds/:guildId/tickets replies to a ticket, or asks the bot to change it.
 * Environment Variables: BOT_TOKEN
 *
 * Body, by action:
 * - { action: 'reply', id, content } posts in the thread and returns { message }. Up to 10 a minute
 *   per person
 * - The others return { success: true }. The bot does them within seconds, and the ticket shows
 *   pendingAction until then. It checks the person's roles again
 *   - { action: 'claim', id }, { action: 'unclaim', id } and { action: 'reopen', id }
 *   - { action: 'close', id, reason? }, with up to 500 characters
 *   - { action: 'add', id, userId } and { action: 'remove', id, userId }
 *
 * Error Responses: 400 a value that is not allowed, 403 not staff, 404 no such ticket, or not for this
 * user, 409 wrong state or still working on the last request, 429 too many replies, or Discord is
 * busy, 502 Discord did not accept the reply
 */
export async function changeTicket(req, access) {
  const body = req.body ?? {};
  if (body.action === 'reply') return reply(access, body);
  if (typeof body.action !== 'string' || !Object.hasOwn(WHEN, body.action)) {
    throw new UserError('Unknown action');
  }
  return sendRequest(access, body);
}
