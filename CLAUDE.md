# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

DestroyerBot Web is a promotional website and dashboard for DestroyerBot, a Discord moderation bot. The application is built with Vue.js 3 (frontend) and Vercel serverless functions (backend), featuring Discord OAuth 2.0 authentication and MongoDB integration.

## Core Architecture

### Serverless-First Design

This project is architected for Vercel's serverless platform:

- **Frontend**: Vue 3 SPA with Vite build system
- **Backend**: Vercel Serverless Functions (not Express) located in `/api` directory
- **Database**: MongoDB with connection caching optimized for serverless (see `api/_lib/db.js`)
- **Authentication**: Cookie-based sessions with Discord OAuth 2.0

The backend uses Vercel serverless functions, not Express routes. Each file in `/api`, except those in `_lib` and `_guilds`, exports a default handler function.

### Key Architectural Patterns

#### 1. Serverless Connection Caching

MongoDB connections are cached globally to prevent connection exhaustion in serverless environments. The pattern in `api/_lib/db.js`:

```javascript
let cachedConnection = null;

export async function connectToDatabase() {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }
  // ... establish new connection
}
```

Always use `connectToDatabase()` before database operations in serverless functions.

#### 2. Session Management

Authentication uses two cookies (see `api/_lib/auth.js`):
- `discord_user`: User information for display in the frontend. Clients can forge it, so the server must never trust it
- `discord_token` (HttpOnly): Discord OAuth access token, the only credential the server accepts

Session helpers in `api/_lib/auth.js`:
- `requireAuth(req)` - Throws if not authenticated, returns `{ token }`
- `setAuthCookies(res, userInfo, accessToken)` - Sets all auth cookies
- `clearAuthCookies(res)` - Clears all auth cookies

All auth cookies are `Secure`. Chrome, Edge and Firefox accept them on `http://localhost`, but Safari does not. Redirects after login and logout must stay relative.

The guild router (`api/_guilds/router.js`) requires a login on every route, and Manage Server on every route that does not name another `access` rule. Handlers there need no check of their own. Any other endpoint for a specific guild must authorize with `getManageableGuild(token, guildId)` from `api/_lib/discord.js`.

#### 3. Frontend Routing

Vue Router configuration in `src/router/index.js` defines five routes:
- `/` - Home page (public)
- `/dashboard` - User dashboard (requires authentication)
- `/guild/:id` - Guild settings page (requires authentication)
- `/guild/:id/leaderboard` - Leaderboard of a guild (requires authentication)
- `/guild/:id/tickets` - Ticket inbox of a guild (requires authentication). The filters and the open ticket are in the query
- `/terms` - Terms of service (public)
- `/privacy` - Privacy policy (public)

The frontend is a client-side SPA. Vercel routing in `vercel.json` rewrites all non-API requests to `/index.html` for SPA functionality.

## Development Commands

### Local Development (Recommended)

```bash
vercel dev
```
Runs both frontend and serverless functions at `http://localhost:3000`. This is the preferred development method as it simulates the full production environment.

### Alternative: Frontend-Only Development

```bash
npm run dev
```
Runs only the Vite development server on `http://localhost:5173`. API functions will not work in this mode.

### Building and Previewing

```bash
npm run build          # Build production bundle
npm run preview        # Preview production build at http://localhost:4173
```

### Code Formatting

```bash
npm run format         # Format code with Prettier
npm run format:check   # Check formatting without changes
```

### Tests

```bash
npm test               # Run the API tests (no network needed)
```

The leaderboard tests, the giveaway, live alert and ticket API tests and one database test are skipped unless `TEST_MONGO_URI` points to a throwaway MongoDB. CI provides one. They delete the database they use, so never point it at a real one.

### Testing Local Production Build with Serverless Functions

```bash
npm run build && vercel dev
```

## Environment Variables

Required in `.env.local` (never commit this file):

```bash
# Discord OAuth
DISCORD_CLIENT_ID=your_client_id_here
DISCORD_CLIENT_SECRET=your_client_secret_here
DISCORD_REDIRECT_URI=http://localhost:3000/api/auth/discord  # Local dev
# Production: https://your-app.vercel.app/api/auth/discord

# MongoDB
MONGODB_URI=your_mongodb_connection_string

# Discord Bot Token (for API calls to Discord)
BOT_TOKEN=your_bot_token_here
```

## API Endpoints Structure

All serverless functions are in `/api`:

### Authentication
- `GET /api/auth/login` - Starts Discord OAuth with a random state
- `GET /api/auth/discord` - Discord OAuth callback handler, rejects a state that does not match the `oauth_state` cookie
- `GET /api/auth/logout` - Session logout endpoint

### Guild Management
`api/guilds.js` serves all of these. Its table lists the routes, and the handlers are in `api/_guilds`.
- `GET /api/guilds` - List user's guilds
- `GET /api/guilds/[guildId]` - Get guild details and settings
- `GET /api/guilds/[guildId]/channels` - Get guild channels
- `GET /api/guilds/[guildId]/roles` - Get guild roles, with whether the bot can give them out and the user can pick them
- `POST /api/guilds/[guildId]/settings` - Save guild settings
- `GET /api/guilds/[guildId]/rolemenus` - List role menus
- `POST /api/guilds/[guildId]/rolemenus` - Create, save, post, move or delete a role menu, chosen by `action` in the body
- `GET /api/guilds/[guildId]/leaderboard` - List members by XP with `?page=`, or find members with `?search=`
- `POST /api/guilds/[guildId]/leaderboard` - Change or reset the XP of one member, chosen by `action` in the body
- `GET /api/guilds/[guildId]/giveaways` - List open giveaways and the last 25 that finished
- `POST /api/guilds/[guildId]/giveaways` - Ask the bot to start, end, cancel or reroll a giveaway, chosen by `action` in the body
- `GET /api/guilds/[guildId]/live` - List the followed streamers with what the bot knows about them
- `GET /api/guilds/[guildId]/ticket-panel` - Tell whether the message that opens tickets is posted
- `POST /api/guilds/[guildId]/ticket-panel` - Ask the bot to post that message
- `GET /api/guilds/[guildId]/tickets` - List tickets, or read one with `?id=`. Also finds the people in it and members to add
- `POST /api/guilds/[guildId]/tickets` - Reply to a ticket, or ask the bot to claim, unclaim, close or reopen it or to add or remove someone, chosen by `action` in the body

Everything under `[guildId]` needs Manage Server, except `tickets`. Its access rule is `ticketStaff` in `api/_lib/ticketAccess.js`: Manage Server, or a staff role of a ticket type in Discord. Roles are remembered for at most a minute. Put `visibleTickets` into every query for tickets, so that a ticket of another type looks like one that doesn't exist. `GET /api/guilds` marks servers where the user only answers tickets with `access: 'tickets'`.

### Utility
- `GET /api/health` - Health check endpoint

### Shared Utilities (`/api/_lib`)
Vercel deploys every file under `/api` as a function, except in folders that start with `_`. The Hobby plan allows 12, so keep shared code here.
- `auth.js` - Authentication helpers and session management
- `autorole.js` - Reads guild roles and checks autorole changes with the same rules as the bot
- `botRequest.js` - Asks the bot to change a document, and tells the page whether it is done. Use it for everything that the bot does for the dashboard
- `checks.js` - Small checks for values from the dashboard, such as IDs and whole numbers
- `birthday.js` - Checks birthday settings with the same rules as the bot. Members' birthdays are personal data that only the bot reads, so don't add them here
- `cors.js` - CORS configuration for serverless functions
- `db.js` - MongoDB connection with serverless caching
- `discord.js` - Discord API interaction helpers
- `giveaway.js` - Checks new giveaways and giveaway settings with the same rules as the bot
- `guildSettings.js` - Loads and saves guild settings in the collection shared with the bot
- `leveling.js` - Checks leveling changes with the same rules as the bot
- `levels.js` - Level totals and the rules for changing XP and levels. They must match the bot's
- `live.js` - Checks live alert settings with the same rules as the bot, and turns links into names
- `memberLevels.js` - The only code that reads or changes member XP. The bot adds XP at the same time, so a change is saved only if the XP is still the same as when it was read
- `roleMenu.js` - Checks role menus, draws their Discord message and keeps the posts up to date. `renderMenu` and `test/fixtures/roleMenuMessages.json` must match the bot's
- `ticketAccess.js` - Decides who may see which tickets
- `ticketMessages.js` - Turns Discord's messages into plain text for the ticket inbox
- `tickets.js` - Checks ticket settings with the same rules as the bot
- `userError.js` - Error with a message for the user and the HTTP status to send

## Frontend Structure

### Components (`/src/components`)

#### Home Components (`/src/components/home/`)
- `Hero.vue` - Site header, headline and Discord login button
- `ModLogPreview.vue` - Sample #mod-logs channel shown in the hero
- `AboutBot.vue` - Bot description and features
- `Features.vue` - Feature highlights
- `Documentation.vue` - Complete command documentation with search and categorized commands
- `Footer.vue` - Footer section

#### UI Components (`/src/components/ui/`)
- `ToggleSwitch.vue` - Reusable toggle switch
- `ChannelSelector.vue` - Discord channel selector dropdown
- `RoleSelector.vue` - Picks up to 5 Discord roles, or up to 25 roles or channels that earn no XP
- `RewardSelector.vue` - Links levels to the roles they give
- `RoleMenus.vue` - Lists, edits, posts and deletes role menus. Has its own save button, so it goes outside the settings form
- `GiveawaySettings.vue` - Giveaway card of the settings form. A section with more than a few fields gets a component like this, so that `GuildSettingsView.vue` stays readable
- `Giveaways.vue` - Lists, starts, ends, cancels and rerolls giveaways. Works on its own like `RoleMenus.vue`, and asks the server again every few seconds while the bot has work to do
- `LiveSettings.vue` - Live alert card of the settings form
- `LiveStreamers.vue` - Lists, adds, edits and removes followed streamers. Saved with the settings form. Asks the server again every few seconds while the bot looks up a new one, and once a minute after 6 minutes
- `TicketSettings.vue` - Ticket card of the settings form
- `TicketTypes.vue` - Adds, edits and removes ticket types. Saved with the settings form
- `TicketPanel.vue` - Shows whether the message that opens tickets is posted, and asks the bot to post it
- `TicketConversation.vue` - One ticket with its messages, a reply box and the actions for staff
- `TicketMessage.vue` - One message of a ticket. Members write these, so show them as text and never with `v-html`
- `TicketPeople.vue` - The people in a ticket, and a search to add more
- `GuildHeader.vue` - Server name and tabs, shared by the pages of a server
- `MemberXpForm.vue` - Form to change the XP or level of one member
- `SettingCard.vue` - Settings section with title, description and controls
- `AppHeader.vue` - Top bar for signed-in pages
- `AppIcon.vue` - Icon set (lucide paths plus Discord and GitHub marks)
- `GuildIcon.vue` - Discord server icon with letter fallback
- `CommandShowcase.vue` - Command display with copy functionality
- `NotificationToast.vue` - Shows messages from `useNotification.js`
- `LegalPage.vue` - Layout shared by the terms and privacy pages

### Views (`/src/views`)
- `HomeView.vue` - Landing page container
- `DashboardView.vue` - Authenticated user dashboard
- `GuildSettingsView.vue` - Guild configuration page with error handling
- `GuildLeaderboardView.vue` - Members of a server by XP, with search and editing
- `GuildTicketsView.vue` - Ticket inbox of a server. The only server page for people without Manage Server
- `TermsView.vue` - Terms of service
- `PrivacyView.vue` - Privacy policy. Update it when the bot or website changes what it stores, logs or sends to outside services

### Composables (`/src/composables`)
- `useAuth.js` - Authentication state, login URL and logout
- `useNotification.js` - Notification system for user feedback
- `usePolling.js` - Loads something again after a while, as long as the page is in view
- `useDebounce.js` - Debounce utility for search inputs
- `useCountUp.js` - Counter animation effects
- `useScrollReveal.js` - Scroll-triggered reveal animations
- `useCardTilt.js` - 3D card tilt effects

### Utilities (`/src/utils`)
- `animations.js` - **Centralized animation timing constants** including durations, delays, debounce timings, and notification durations. Always import timing values from this file instead of using magic numbers.
- `birthdayPreview.js` - Writes a sample birthday post. Must fill in the message like the bot's `buildPost`
- `callApi.js` - Calls an endpoint and turns failures into messages for the user
- `changedFields.js` - Finds the settings that changed since the page loaded
- `formatTime.js` - Writes a date and time in the user's timezone
- `giveawayPolling.js` - Decides when the list of giveaways loads again
- `keepFocus.js` - Keeps the keyboard focus when a list changes
- `streamerNames.js` - Reads a streamer's name or link, for the page and the API. `parseStreamer` and `test/fixtures/streamerNames.json` must match the bot's
- `ticketDrafts.js` - Replies that were not sent yet
- `ticketMessages.js` - Adds new messages to the ones on screen
- `ticketPanelPolling.js` - Decides when the ticket panel loads again

### Data (`/src/data`)
- `commands.js` - Bot command showcase data
- `documentation.js` - Full command documentation with categories

## Important Implementation Details

### Discord OAuth Flow

1. User clicks "Log in with Discord" in `Hero.vue`
2. `/api/auth/login` sets the `oauth_state` cookie and redirects to the Discord authorization URL
3. Discord redirects to `/api/auth/discord` with authorization code
4. Backend exchanges code for access token, fetches user data
5. Backend sets authentication cookies via `setAuthCookies()`
6. Backend redirects to `/dashboard`
7. Frontend reads `discord_user` cookie and displays dashboard

### Logout

`logout()` in `useAuth.js` navigates to `/api/auth/logout`, which clears the auth cookies and redirects to `/`. It returns nothing and cannot fail in the page, so callers need no error handling.

### Vercel Deployment Configuration

`vercel.json` contains:
- Guild routing: Rewrites everything under `/api/guilds/` to the `api/guilds.js` function
- SPA routing: Rewrites all non-API requests to `/index.html`
- Asset caching: Static assets cached for 1 year
- Function timeout: 10 seconds for all API functions

### MongoDB Schema

Mongoose schemas are in `/models`: `GuildSettings.js`, `MemberLevel.js`, `RoleMenu.js`, `Giveaway.js`, `GiveawayEntry.js`, `LiveChannel.js`, `Ticket.js`, `ReplyCount.js`, `SavedMemberRoles.js`, `ScheduledJob.js`, `GuildCache.js` and `ChannelCache.js`. The bot writes `savedmemberroles`, the dashboard only deletes from it. Both edit `rolemenus`, so keep the fields of `RoleMenu.js` the same as in the bot. The same goes for `MemberLevel.js` and `ScheduledJob.js`. After an XP change, the dashboard stores a `leveling-rewards` job, and the bot updates the member's reward roles. Read them before you change stored fields.

The fields of `Giveaway.js` and `GiveawayEntry.js` are also the same as in the bot, which creates their indexes. Only the bot posts giveaways, picks winners and changes `status` after `starting`. The dashboard stores what it wants in `request` with one atomic update, and then a `giveaway-request` job that makes the bot read it. The bot clears `request` when it is done, and writes a refusal in `problem`. A new request is refused while another is pending, but replaces one that is older than 5 minutes.

The fields of `LiveChannel.js` are also the same as in the bot, which is the only one that writes it. Admins' choices are in `live.streamers` of the guild settings. `name` and `platform` there lead to the `LiveChannel` with that name in `names`. Without one, the bot has not looked up the streamer yet. To add a platform, add it to `PLATFORM_LABELS` and the rules in `streamerNames.js`, the `platform` list in `GuildSettings.js` and `URLS` in `api/_guilds/live.js`.

The fields of `Ticket.js` are also the same as in the bot, which creates its indexes. Only the bot opens, claims, closes and reopens tickets and changes who is in them. The dashboard stores what it wants in `request`, with the same rules as for giveaways, and then a `ticket-request` job with `data: { ticketId }`. The bot checks the person's roles again. Two things go straight to Discord: reading messages and sending replies. After a reply the dashboard sets `lastActivityAt`, `waitingOn` and `warnedAt`. Messages are never stored or logged. `ReplyCount.js` is only used here, and counts replies so that a person can send 10 a minute.

Saving ticket types, the panel's channel or its text also stores a `ticket-panel` job. The bot then posts, moves, changes or deletes the message. New types get their `id` on the server. The page sends the types it loaded as `savedTypes`, and saving is refused when someone changed them meanwhile.

## Common Development Tasks

### Using Animation Constants

Always use centralized animation constants from `/src/utils/animations.js` instead of hardcoded values:

```javascript
import { ANIMATION_DURATION, NOTIFICATION_DURATION, DEBOUNCE_DELAY } from '@/utils/animations.js'

// ✅ Good - uses centralized constants
setTimeout(() => {
  copiedCommand.value = null
}, COPY_FEEDBACK_DURATION)

const debouncedSearch = useDebounce(searchQuery, DEBOUNCE_DELAY.DEFAULT)
showNotification('Settings saved!', 'success', NOTIFICATION_DURATION.DEFAULT)

// ❌ Bad - hardcoded magic numbers
setTimeout(() => {
  copiedCommand.value = null
}, 2000)
```

Available constants:
- `ANIMATION_DURATION` - Standard animation durations (INSTANT, FAST, NORMAL, SLOW, LONG, COUNTER)
- `NOTIFICATION_DURATION` - Notification display times (SHORT, DEFAULT, LONG, PERSISTENT)
- `DEBOUNCE_DELAY` - Input debounce delays (FAST, DEFAULT, SLOW)
- `DROPDOWN_TIMING` - Dropdown open/close timing
- `TICKET_DELAY` - Time between loads of the ticket inbox (CONVERSATION, LIST, SLOW)
- `COPY_FEEDBACK_DURATION` - Duration for copy feedback messages
- `ENTRANCE_ANIMATION` - Initial delays for staggered animations

### Adding a Guild Endpoint

This adds no function, so prefer it for anything under `/api/guilds`:

1. Create a file in `/api/_guilds` that exports a handler. It returns the response body, or throws a `UserError`:
```javascript
export async function listGiveaways(req, { token, guildId, guild }) {
  return { giveaways: [] };
}
```
2. Add its route to the table in `/api/guilds.js`:
```javascript
'/:guildId/giveaways': { methods: { GET: listGiveaways } },
```

`createGuildRouter` in `api/_guilds/router.js` describes the other options of a route. Read the guild ID from the second argument, never from `req.query`, because callers can replace it there.

### Adding a New Serverless Function

1. Create new file in `/api` directory (e.g., `/api/example.js`)
2. Export default handler function:
```javascript
import { corsMiddleware } from './_lib/cors.js';
import { connectToDatabase } from './_lib/db.js';
import { requireAuth } from './_lib/auth.js';

async function handler(req, res) {
  try {
    // Throws 'Not authenticated' without a token
    const { token } = requireAuth(req);

    // Connect to database if needed
    await connectToDatabase();

    // Handle request
    return res.status(200).json({ success: true });
  } catch (error) {
    if (error.message === 'Not authenticated') {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    console.error('Error in example handler:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

export default corsMiddleware(handler);
```

### Adding a New Frontend Route

1. Create the page component in `/src/views`
2. Add route to `/src/router/index.js`
3. Component will automatically work with SPA routing

### Working with Discord API

Use helpers from `/api/_lib/discord.js` for Discord API interactions. The `BOT_TOKEN` environment variable is available for bot-authenticated requests.

## Tech Stack Summary

`package.json` has the version ranges. `package-lock.json` has the exact versions.

**Frontend:**
- Vue 3 (Composition API)
- Vue Router 4
- Tailwind CSS v4
- Vite 8
- Vercel Analytics

**Backend:**
- Vercel Serverless Functions
- MongoDB with Mongoose 9
- Discord OAuth 2.0
- Cookie-based sessions

**Development:**
- Prettier for code formatting
- Vercel CLI for local development

## Deployment

Deployment is automatic via Vercel:
- Pushes to `main` branch trigger production deployments
- Other branches create preview deployments
- Environment variables must be configured in Vercel dashboard

### Post-Deployment Verification
1. Test Discord OAuth login flow
2. Verify `/api/health` endpoint responds
3. Check MongoDB connection
4. Test dashboard and guild settings pages

## Related Documentation

- Main README: `README.md`
- Authentication Guide: `README-AUTH.md`
- Bot Repository: https://github.com/destroyerdust/DestroyerBot
