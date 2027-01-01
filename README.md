# DestroyerBot Web

A promotional website and dashboard for DestroyerBot, the ultimate Discord moderation bot to keep your server safe and organized.

## About DestroyerBot

DestroyerBot is a personal Discord bot built with Discord.js v14, featuring:
- Utility commands (ping, user info, server stats)
- Gaming integrations (WoW Raider IO character/guild stats, Pokemon TCG card searches)
- Advanced role-based permission system
- Weather forecasting with Pirate Weather API
- Moderation tools and customizable command permissions

## Tech Stack

### Frontend
- **Framework**: Vue.js 3.5.22 with Vue Router 4.6.3
- **Build Tool**: Vite 5.4.11
- **Styling**: Tailwind CSS v4.1.16
- **Analytics**: Vercel Analytics

### Backend
- **Architecture**: Fully serverless (Vercel Functions)
- **API**: Vercel Serverless Functions with Express-style handlers
- **Authentication**: Discord OAuth 2.0
- **Session Management**: Cookie-based with secure httpOnly cookies
- **Database**: MongoDB with Mongoose (serverless-optimized connection caching)
- **CORS**: Configured middleware for cross-origin requests

## Features

### Public Website
- Hero with a sample `#mod-logs` channel showing what the bot posts
- **Discord OAuth Login** - "Log in with Discord" button initiates authentication
- Bot description and technical details (Discord.js v14, Node.js)
- Searchable command list with category filters and subcategory headings:
  - Server info: `/server-info`, `/channel-info`, `/user-info`, `/avatar-info`, `/role-info`, `/role-list`
  - Management: `/kick`, `/setnick`, `/clean`, `/log`, `/welcome`, `/rolemenu`, `/rank`, `/leaderboard`, `/leveling`, `/xp`, `/birthday`, `/birthday-admin`, `/giveaway`, `/giveaway-settings`, `/live`, `/ticket`, `/ticket-settings`, `/permission`, `/togglecommand`
  - Games: `/rio`, `/wow`, `/pokemon`, `/archidekt`, `/roll`
  - Utility: `/help`, `/ping`, `/bot-stats`, `/weather`
- Real-time command copying with clipboard API
- Responsive dark theme

### User Dashboard
- **Discord Authentication** - Secure OAuth 2.0 login flow
- **User Profile Display** - Shows Discord avatar, username, email, and user ID
- **Server List** - Counts the servers you can manage or answer tickets in, and shows your part in each
- **Guild Management** - View and configure settings for servers where you have admin permissions
- **Ticket Inbox** - Read, answer, claim, close and reopen tickets. Ticket staff can use it without Manage Server
- **Session Management** - Cookie-based authentication with 7-day expiration
- **Logout Functionality** - Secure session termination with error handling and loading states

## Project Structure

```
DestroyerBot-web/
├── .env.local                     # Environment variables (not in repo)
├── README.md                      # Main documentation
├── README-AUTH.md                 # Authentication setup guide
│
├── api/                           # Vercel serverless functions
│   ├── _lib/                      # Shared utilities (not deployed as functions)
│   │   ├── auth.js                # Authentication helpers
│   │   ├── autorole.js            # Guild roles and autorole checks
│   │   ├── birthday.js            # Birthday settings checks
│   │   ├── cors.js                # CORS configuration
│   │   ├── db.js                  # Database connection
│   │   ├── discord.js             # Discord API helpers
│   │   ├── giveaway.js            # Giveaway and giveaway settings checks
│   │   ├── leveling.js            # Leveling checks
│   │   ├── levels.js              # Level totals and XP change rules
│   │   ├── live.js                # Live alert settings checks
│   │   ├── memberLevels.js        # Reads and changes member XP
│   │   ├── roleMenu.js            # Role menu checks and Discord posts
│   │   ├── ticketAccess.js        # Who may see which tickets
│   │   ├── ticketMessages.js      # Discord messages as plain text
│   │   ├── tickets.js             # Ticket settings checks
│   │   └── userError.js           # Errors that are shown to the user
│   │
│   ├── auth/                      # Authentication endpoints
│   │   ├── discord.js             # Discord OAuth callback handler
│   │   └── logout.js              # Logout endpoint
│   │
│   ├── _guilds/                   # Guild endpoints (not deployed as functions)
│   │   ├── router.js              # Checks access and passes requests on
│   │   ├── list.js                # List user guilds
│   │   ├── details.js             # Get guild details & settings
│   │   ├── channels.js            # Get guild channels
│   │   ├── giveaways.js           # List giveaways and ask the bot to change them
│   │   ├── leaderboard.js         # List and find members, change their XP
│   │   ├── live.js                # List streamers and whether they are live
│   │   ├── roles.js               # Get guild roles
│   │   ├── rolemenus.js           # List, save, post and delete role menus
│   │   ├── settings.js            # Save guild settings
│   │   ├── ticketPanel.js         # Ask the bot to post the ticket panel
│   │   └── tickets.js             # List, read and answer tickets
│   │
│   ├── guilds.js                  # The function for all guild endpoints
│   └── health.js                  # Health check endpoint
│
├── src/                           # Frontend Vue.js application
│   ├── main.js                    # Vue app entry point
│   ├── App.vue                    # Root component
│   │
│   ├── components/                # Vue components
│   │   ├── home/                  # Home page components
│   │   │   ├── Hero.vue           # Hero section with login button
│   │   │   ├── AboutBot.vue       # Bot description
│   │   │   ├── Features.vue       # Feature highlights
│   │   │   ├── Documentation.vue  # Complete command documentation
│   │   │   └── Footer.vue         # Footer section
│   │   └── ui/                    # Reusable UI components
│   │       ├── ToggleSwitch.vue   # Toggle switch component
│   │       ├── ChannelSelector.vue # Discord channel selector
│   │       ├── RoleSelector.vue   # Discord role selector
│   │       ├── RewardSelector.vue # Level and role list for leveling rewards
│   │       ├── RoleMenus.vue      # Role menu list and editor
│   │       ├── Giveaways.vue      # Giveaway list and form
│   │       ├── LiveStreamers.vue  # Followed streamers list and form
│   │       ├── TicketTypes.vue    # Ticket type list and form
│   │       ├── TicketPanel.vue    # State of the message that opens tickets
│   │       ├── TicketConversation.vue # One ticket with its actions
│   │       ├── TicketMessage.vue  # One message of a ticket
│   │       ├── TicketPeople.vue   # People in a ticket
│   │       ├── GuildHeader.vue    # Server name and tabs
│   │       ├── MemberXpForm.vue   # Form to change XP or levels
│   │       ├── SettingCard.vue    # Settings card container
│   │       └── CommandShowcase.vue # Command display with copy
│   │
│   ├── views/                     # Page views
│   │   ├── HomeView.vue           # Home page container
│   │   ├── DashboardView.vue      # User dashboard (authenticated)
│   │   ├── GuildSettingsView.vue  # Guild settings page
│   │   ├── GuildLeaderboardView.vue # Leaderboard page of a guild
│   │   ├── GuildTicketsView.vue   # Ticket inbox of a guild
│   │   ├── TermsView.vue          # Terms of service
│   │   └── PrivacyView.vue        # Privacy policy
│   │
│   ├── composables/               # Vue composables
│   │   ├── useAuth.js             # Authentication logic
│   │   ├── useNotification.js     # Notification system
│   │   ├── useDebounce.js         # Debounce utility
│   │   ├── usePolling.js          # Loads again while the page is in view
│   │   ├── useCountUp.js          # Counter animations
│   │   └── useScrollReveal.js     # Scroll reveal effects
│   │
│   ├── utils/                     # Utility functions and constants
│   │   ├── animations.js          # Centralized animation timing constants
│   │   ├── birthdayPreview.js     # Sample birthday post
│   │   ├── callApi.js             # Calls the dashboard endpoints
│   │   ├── changedFields.js       # Settings that changed since the page loaded
│   │   ├── formatTime.js          # Date and time as text
│   │   ├── keepFocus.js           # Keyboard focus when a list changes
│   │   ├── streamerNames.js       # Reads the name or link of a streamer
│   │   ├── ticketDrafts.js        # Replies that were not sent yet
│   │   ├── ticketMessages.js      # Adds new messages to the ones on screen
│   │   └── ticketPanelPolling.js  # When the ticket panel loads again
│   │
│   ├── data/                      # Static data and configurations
│   │   ├── commands.js            # Bot command showcase data
│   │   └── documentation.js       # Full command documentation
│   │
│   ├── router/
│   │   └── index.js               # Vue Router configuration
│   │
│   └── assets/
│       └── main.css               # Tailwind CSS + custom styles
│
└── public/                        # Static assets
```

### Key Features:
- Component-based architecture with Vue 3 Composition API
- Vue Router for SPA navigation (`/`, `/dashboard`, `/guild/:id`, `/terms`, and `/privacy` routes)
- Vercel serverless functions for both development and production
- MongoDB integration with connection caching for serverless
- Cookie-based session management with error handling
- Centralized animation timing constants for consistent UX
- Responsive design with Tailwind CSS v4
- Reusable composables for common functionality (auth, notifications, debouncing)

## Development

### Prerequisites

- Node.js (v16 or higher)
- npm or pnpm

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/destroyerdust/DestroyerBot-web.git
   cd destroyerbot-web
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   # Create .env.local file with:
   DISCORD_CLIENT_ID=your_client_id
   DISCORD_CLIENT_SECRET=your_client_secret
   DISCORD_REDIRECT_URI=http://localhost:3000/api/auth/discord
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

5. Open [http://localhost:5173](http://localhost:5173) in your browser.

### Local Development with Serverless Functions

**Recommended**: Use Vercel Dev for local development to test the full serverless environment:

```bash
# Install Vercel CLI globally (if not already installed)
npm i -g vercel

# Start Vercel dev environment (frontend + API functions)
vercel dev
```

This will start both the frontend and all serverless API functions at `http://localhost:3000`.

**Alternative**: Frontend-only development (no API functions):
```bash
npm run dev  # Runs on http://localhost:5173
```

### Environment Variables

Create a `.env.local` file in the project root:

```bash
# Discord OAuth
DISCORD_CLIENT_ID=your_client_id_here
DISCORD_CLIENT_SECRET=your_client_secret_here
DISCORD_REDIRECT_URI=http://localhost:3000/api/auth/discord

# MongoDB
MONGODB_URI=your_mongodb_connection_string

# Discord Bot Token (for API calls)
BOT_TOKEN=your_bot_token_here
```

**Important**: Never commit `.env.local` to version control. It's already in `.gitignore`.

### Testing Production Build Locally

To test the production build:
```bash
npm run build
npm run preview
```
Then open [http://localhost:4173](http://localhost:4173)

### Discord OAuth Setup

For authentication to work, you need to configure your Discord application:

1. Go to [Discord Developer Portal](https://discord.com/developers/applications)
2. Select your application
3. Navigate to OAuth2 → General
4. Add redirect URI: `http://localhost:3000/api/auth/discord`
5. Save changes

**For detailed authentication setup, see [README-AUTH.md](./README-AUTH.md)**

### Build for Production

```bash
npm run build
```

### Preview Production Build

```bash
npm run preview
```

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite development server (frontend) on port 5173 |
| `npm run build` | Build production bundle with Vite |
| `npm run preview` | Preview production build locally |
| `npm run format` | Format code with Prettier |
| `npm run format:check` | Check code formatting without making changes |

**Note**: For full serverless API functionality during development, use `vercel dev` instead of `npm run dev`. This will run both the frontend and all serverless functions locally.

## Deployment

### Vercel Deployment (Recommended)

The application is optimized for Vercel's serverless platform with automatic deployments.

#### Initial Setup

1. **Connect Repository to Vercel**:
   - Go to [Vercel Dashboard](https://vercel.com/dashboard)
   - Click "New Project"
   - Import your Git repository
   - Vercel will auto-detect the framework (Vite)

2. **Configure Environment Variables**:
   In Project Settings → Environment Variables, add:
   ```
   DISCORD_CLIENT_ID=773000914319048736
   DISCORD_CLIENT_SECRET=your_production_secret
   DISCORD_REDIRECT_URI=https://your-app.vercel.app/api/auth/discord
   MONGODB_URI=your_mongodb_connection_string
   BOT_TOKEN=your_bot_token
   ```

3. **Update Discord Application**:
   - Go to [Discord Developer Portal](https://discord.com/developers/applications)
   - Add redirect URI: `https://your-app.vercel.app/api/auth/discord`

4. **Deploy**:
   ```bash
   git push origin main
   ```
   Vercel will automatically build and deploy your application.

#### Automatic Deployments

- **Production**: Pushes to `main` branch trigger production deployments
- **Preview**: Pushes to other branches create preview deployments
- **Pull Requests**: Automatic preview deployments for every PR

### Manual Deployment

If you prefer manual deployments:

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy to production
vercel --prod
```

### Post-Deployment Checklist

- ✅ Verify environment variables are set
- ✅ Test Discord OAuth login flow
- ✅ Verify MongoDB connection
- ✅ Check all API endpoints (`/api/health`, `/api/guilds`, etc.)
- ✅ Test dashboard functionality
- ✅ Verify guild settings page works

## Repository

- **Bot Code**: [DestroyerBot](https://github.com/destroyerdust/DestroyerBot)
- **Site Code**: [DestroyerBot-web](https://github.com/destroyerdust/DestroyerBot-web)

## Invite DestroyerBot

Click the invite button on the site or visit: [Discord OAuth2](https://discord.com/oauth2/authorize?client_id=773000914319048736&scope=bot%20applications.commands&permissions=347136)

## License

© 2025 DestroyerBot. All rights reserved.
