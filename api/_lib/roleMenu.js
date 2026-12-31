/**
 * Checks role menus with the same rules as the bot's /rolemenu command, and keeps their posts up to date.
 * @module api/_lib/roleMenu
 */

const CUSTOM_EMOJI = /^<(a?):(\w{2,32}):(\d{17,20})>$/;

function toDiscordEmoji(emoji) {
  const [, animated, name, id] = emoji.match(CUSTOM_EMOJI) ?? [];
  return id ? { id, name, animated: animated === 'a' } : { name: emoji };
}

/**
 * Draws the Discord message of a menu. The bot's utils/roleMenu.js must draw the same message:
 * test/fixtures/roleMenuMessages.json is identical in both repos.
 *
 * @param {Object} menu - A role menu
 * @returns {{embeds: Object[], components: Object[]}} The message, as Discord's API expects it
 */
export function renderMenu({ id, title, description, style, mode, roles }) {
  const embeds = [{ title, ...(description && { description }), color: 0x5865f2 }];
  if (roles.length === 0) return { embeds, components: [] };

  const withEmoji = ({ emoji }) => emoji && { emoji: toDiscordEmoji(emoji) };
  if (style === 'dropdown') {
    const dropdown = {
      type: 3,
      custom_id: `rolemenu:${id}`,
      placeholder: `Pick ${mode === 'one' ? 'a role' : 'roles'} to add or remove`,
      min_values: 1,
      max_values: mode === 'one' ? 1 : roles.length,
      options: roles.map(role => ({ label: role.label, value: role.roleId, ...withEmoji(role) })),
    };
    return { embeds, components: [{ type: 1, components: [dropdown] }] };
  }

  const buttons = roles.map(role => ({
    type: 2,
    style: 2,
    label: role.label,
    custom_id: `rolemenu:${id}:${role.roleId}`,
    ...withEmoji(role),
  }));
  const rows = [];
  while (buttons.length > 0) rows.push({ type: 1, components: buttons.splice(0, 5) });
  return { embeds, components: rows };
}
