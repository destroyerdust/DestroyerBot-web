/**
 * Turns Discord's messages into text for the ticket inbox. The page shows all of it as plain text.
 * @module api/_lib/ticketMessages
 */

import { getAvatarUrl } from './discord.js';

const ADDED = 1;
const REMOVED = 2;
const MARKDOWN = /[\\*_~`|[\]<>@:#]/g;
const SPECIAL = /<(?:@!?(\d+)|@&(\d+)|#(\d+)|a?:(\w+):\d+|t:(-?\d{1,12})(?::\w)?)>/g;
// What getReplyPrefix writes
const REPLY = /^\*\*((?:\\.|[^*\\])+)\*\* \(staff, via web\): ([^]*)$/;

/** Starts a reply, because the bot posts it and members must see who wrote it. */
export const getReplyPrefix = name => `**${name.replace(MARKDOWN, '\\$&')}** (staff, via web): `;

const nameOf = user => user.global_name ?? user.username;

const toFile = ({ filename, url }) => ({
  name: filename,
  url: /^https?:\/\//i.test(url) ? url : null,
});

/** The bot's first message has the answers from the form in an embed. Link previews are left out. */
const toLines = ({ title, description, fields = [] }) =>
  [title, description, ...fields.flatMap(({ name, value }) => [name, value])]
    .filter(Boolean)
    .join('\n');

function getNote({ type, mentions, sticker_items: stickers = [] }, isForwarded, isEmpty) {
  const people = mentions.map(nameOf).join(', ');
  if (type === ADDED) return `Added ${people}`;
  if (type === REMOVED) return `Removed ${people}`;
  if (stickers.length > 0) return `Sticker: ${stickers.map(({ name }) => name).join(', ')}`;
  if (isForwarded) return 'Forwarded';
  return isEmpty ? 'This has no text. Open the ticket in Discord to see it.' : '';
}

/**
 * Prepares the messages of a ticket for the page.
 *
 * @param {Object[]} messages - As Discord sends them, the newest first
 * @param {Object} context
 * @param {Object} context.guild - As in ticketStaff, for the names of roles
 * @param {Object} context.ticket - For the names of people
 * @param {string} context.botId
 * @returns {{id: string, name: string, avatarUrl: string, time: string, isEdited: boolean, isStaff: boolean, content: string, embeds: string[], files: {name: string, url: string|null}[], note: string}[]}
 *   The oldest first. isStaff marks replies from the dashboard, which have the name of the staff
 *   member instead of the bot's. note says what a message without text is
 */
export function toPageMessages(messages, { guild, ticket, botId }) {
  // Discord does not say who a mention is if it pinged nobody
  const names = new Map([
    ...messages.flatMap(({ author, mentions }) =>
      [author, ...mentions].map(user => [user.id, nameOf(user)])
    ),
    ...ticket.events.map(({ by }) => [by.id, by.name]),
    [ticket.openerId, ticket.openerName],
  ]);
  const roleName = id => guild.roles.find(role => role.id === id)?.name ?? 'deleted role';
  const toText = text =>
    text.replace(SPECIAL, (_, userId, roleId, channelId, emoji, seconds) => {
      if (userId) return `@${names.get(userId) ?? userId}`;
      if (roleId) return `@${roleName(roleId)}`;
      if (channelId) return '#channel';
      if (emoji) return `:${emoji}:`;
      const date = new Date(seconds * 1000);
      return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
    });

  return messages.toReversed().map(message => {
    const { author } = message;
    const forwarded = (message.message_snapshots ?? []).map(({ message: original }) => original);
    const parts = [message, ...forwarded];
    const text = parts
      .map(({ content }) => content)
      .filter(Boolean)
      .join('\n');
    // Only the bot's own messages count, because everyone can write text that looks like this
    const [, staffName, reply] = (author.id === botId && text.match(REPLY)) || [];
    const embeds = parts
      .flatMap(part => part.embeds)
      .filter(({ type }) => type === 'rich')
      .map(embed => toText(toLines(embed)));
    const files = parts.flatMap(({ attachments }) => attachments).map(toFile);
    const isEmpty = !text && embeds.length === 0 && files.length === 0;
    return {
      id: message.id,
      name: staffName?.replace(/\\(.)/g, '$1') ?? nameOf(author),
      avatarUrl: getAvatarUrl(guild.id, { user: author }),
      time: message.timestamp,
      isEdited: message.edited_timestamp !== null,
      isStaff: staffName !== undefined,
      content: toText(reply ?? text),
      embeds,
      files,
      note: getNote(message, forwarded.length > 0, isEmpty),
    };
  });
}
