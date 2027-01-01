/**
 * Every request under /api/guilds. vercel.json sends the longer addresses here too.
 * To add one, add a file to _guilds and a route below.
 * @module api/guilds
 */

import { createGuildRouter, loginOnly } from './_guilds/router.js';
import { listGuilds } from './_guilds/list.js';
import { getDetails } from './_guilds/details.js';
import { listChannels } from './_guilds/channels.js';
import { listRoles } from './_guilds/roles.js';
import { saveSettings } from './_guilds/settings.js';
import { changeMenu, listMenus } from './_guilds/rolemenus.js';
import { changeMember, listMembers } from './_guilds/leaderboard.js';
import { changeGiveaway, listGiveaways } from './_guilds/giveaways.js';
import { listStreamers } from './_guilds/live.js';
import { getPanel, postPanel } from './_guilds/ticketPanel.js';
import { changeTicket, getTickets } from './_guilds/tickets.js';
import { ticketStaff } from './_lib/ticketAccess.js';

const TICKETS_UNAVAILABLE = 'Tickets are unavailable right now. Try again later.';

export default createGuildRouter({
  '/': { methods: { GET: listGuilds }, access: loginOnly },
  '/:guildId': { methods: { GET: getDetails } },
  '/:guildId/channels': { methods: { GET: listChannels } },
  '/:guildId/roles': { methods: { GET: listRoles } },
  '/:guildId/settings': { methods: { POST: saveSettings } },
  '/:guildId/rolemenus': {
    methods: { GET: listMenus, POST: changeMenu },
    outage: 'Role menus are unavailable right now. Try again later.',
  },
  '/:guildId/leaderboard': {
    methods: { GET: listMembers, POST: changeMember },
    outage: 'Leveling is unavailable right now. Try again later.',
  },
  '/:guildId/giveaways': {
    methods: { GET: listGiveaways, POST: changeGiveaway },
    outage: 'Giveaways are unavailable right now. Try again later.',
  },
  '/:guildId/live': {
    methods: { GET: listStreamers },
    outage: 'Live alerts are unavailable right now. Try again later.',
  },
  '/:guildId/ticket-panel': {
    methods: { GET: getPanel, POST: postPanel },
    outage: TICKETS_UNAVAILABLE,
  },
  // The only page for people who can't manage the server
  '/:guildId/tickets': {
    methods: { GET: getTickets, POST: changeTicket },
    access: ticketStaff,
    outage: TICKETS_UNAVAILABLE,
  },
});
