import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import login from './api/auth/login.js';
import discordCallback from './api/auth/discord.js';
import logout from './api/auth/logout.js';
import {
  canManageGuild,
  getCachedGuildChannels,
  getCachedUserGuilds,
  getManageableGuild,
} from './api/_lib/discord.js';
import { loadGuildSettings, saveGuildSettings } from './api/_lib/guildSettings.js';
import { checkAutorole } from './api/_lib/autorole.js';
import { checkLeveling } from './api/_lib/leveling.js';
import getRoles from './api/guilds/[guildId]/roles.js';
import roleMenus from './api/guilds/[guildId]/rolemenus.js';
import leaderboard from './api/guilds/[guildId]/leaderboard.js';

// Load environment variables
dotenv.config({ path: '.env.local' });

const app = express();
const PORT = 3000;

// MongoDB Connection
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB connected successfully');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

// Connect to MongoDB
connectDB();

// Support both dev (5173) and preview (4173) modes
const ALLOWED_ORIGINS = [
  'http://localhost:5173', // Vite dev server
  'http://localhost:4173'  // Vite preview server
];

// Middleware
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);

    if (ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

// Auth endpoints share the serverless handlers
app.get('/api/auth/login', login);
app.get('/api/auth/discord', discordCallback);
app.get('/api/auth/logout', logout);

// Individual guild endpoint
app.get('/api/guilds/:id', async (req, res) => {
  const { id } = req.params;
  const token = req.cookies?.discord_token;

  if (!token) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const { guild, status, error } = await getManageableGuild(token, id);

    if (!guild) {
      return res.status(status).json({ error });
    }

    const settings = await loadGuildSettings(id);

    return res.status(200).json({ 
      guild: {
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        owner: guild.owner
      },
      settings
    });
  } catch (error) {
    console.error('Error fetching guild:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Fetch guild channels endpoint
app.get('/api/guilds/:id/channels', async (req, res) => {
  const { id } = req.params;
  const token = req.cookies?.discord_token;

  if (!token) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const { guild, status, error } = await getManageableGuild(token, id);

    if (!guild) {
      return res.status(status).json({ error });
    }

    // Fetch channels with MongoDB caching
    const botToken = process.env.BOT_TOKEN;
    const channelResult = await getCachedGuildChannels(id, botToken);

    return res.status(200).json({
      channels: channelResult.channels,
      ...(channelResult.warning && { warning: channelResult.warning })
    });
  } catch (error) {
    console.error('Error fetching guild channels:', error);
    return res.status(200).json({ 
      channels: [],
      warning: 'An error occurred while fetching channels.'
    });
  }
});

// Guild roles share the serverless handler. Express 5 makes req.query read-only, so it is replaced
app.get('/api/guilds/:guildId/roles', (req, res) => {
  Object.defineProperty(req, 'query', { value: req.params });
  return getRoles(req, res);
});

// Role menus share the serverless handler in the same way
app.route('/api/guilds/:guildId/rolemenus').all((req, res) => {
  Object.defineProperty(req, 'query', { value: req.params });
  return roleMenus(req, res);
});

// The leaderboard also reads the page and the search text from the query
app.route('/api/guilds/:guildId/leaderboard').all((req, res) => {
  Object.defineProperty(req, 'query', { value: { ...req.query, ...req.params } });
  return leaderboard(req, res);
});

// Save guild settings endpoint
app.post('/api/guilds/:id/settings', async (req, res) => {
  const { id } = req.params;
  const token = req.cookies?.discord_token;

  if (!token) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const { guild, status, error } = await getManageableGuild(token, id);

    if (!guild) {
      return res.status(status).json({ error });
    }

    const problem =
      (await checkAutorole(token, id, req.body?.autorole)) ??
      (await checkLeveling(token, id, req.body?.leveling));

    if (problem) {
      return res.status(problem.status).json({ error: problem.error });
    }

    const settings = await saveGuildSettings(id, req.body);

    return res.status(200).json({ success: true, settings });
  } catch (error) {
    console.error('Error saving guild settings:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Guilds endpoint
app.get('/api/guilds', async (req, res) => {
  // Get access token from cookie
  const token = req.cookies?.discord_token;

  if (!token) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    // Fetch user's guilds with caching
    const result = await getCachedUserGuilds(token);

    if (result.error) {
      return res.status(result.status || 500).json({ error: 'Failed to fetch guilds' });
    }

    const guilds = result.guilds;

    const manageableGuilds = guilds.filter(canManageGuild);

    // Return guilds with relevant information
    const formattedGuilds = manageableGuilds.map(guild => ({
      id: guild.id,
      name: guild.name,
      icon: guild.icon,
      owner: guild.owner,
      permissions: guild.permissions,
    }));

    return res.status(200).json({ guilds: formattedGuilds });
  } catch (error) {
    console.error('Error fetching guilds:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Auth server is running' });
});

app.listen(PORT, () => {
  console.log(`🚀 Auth server running on http://localhost:${PORT}`);
  console.log(`📱 Frontend can run on:`);
  console.log(`   - Dev mode:     http://localhost:5173 (npm run dev)`);
  console.log(`   - Preview mode: http://localhost:4173 (npm run preview)`);
  console.log(`🔐 Discord OAuth redirect: ${process.env.DISCORD_REDIRECT_URI}`);
});
