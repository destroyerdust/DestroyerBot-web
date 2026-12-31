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
} from './api/lib/discord.js';
import GuildSettings, { pickEditableSettings } from './models/GuildSettings.js';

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

    // Get stored settings from database or return defaults
    let guildSettingsDoc = await GuildSettings.findOne({ guildId: id });

    if (!guildSettingsDoc) {
      // Return default settings if not found
      guildSettingsDoc = {
        prefix: '!',
        welcomeEnabled: false,
        welcomeMessage: '',
        welcome: {
          enabled: false,
          channelId: null,
          message: 'Welcome to the server!'
        },
        filterProfanity: false,
        antiSpam: false,
        linkFilter: false,
        logDeletes: false,
        logMembers: false,
        logModeration: false,
        logs: {
          enabled: false,
          channelId: null,
          messageCreate: true,
          messageDelete: true
        }
      };
    } else {
      // Migrate old data to new structure if needed
      let needsMigration = false;

      // Migrate welcome settings
      if (!guildSettingsDoc.welcome && (guildSettingsDoc.welcomeEnabled !== undefined || guildSettingsDoc.welcomeMessage !== undefined)) {
        guildSettingsDoc.welcome = {
          enabled: guildSettingsDoc.welcomeEnabled || false,
          channelId: null, // Will be set by user
          message: guildSettingsDoc.welcomeMessage || 'Welcome to the server!'
        };
        needsMigration = true;
      }

      // Migrate log settings
      if (!guildSettingsDoc.logs) {
        guildSettingsDoc.logs = {
          enabled: false,
          channelId: guildSettingsDoc.logChannelId || null,
          messageCreate: guildSettingsDoc.logDeletes || false, // Assuming logDeletes was for message events
          messageDelete: guildSettingsDoc.logDeletes || false
        };
        needsMigration = true;
      } else if (guildSettingsDoc.logs.enabled === undefined) {
        guildSettingsDoc.logs.enabled = false;
        needsMigration = true;
      }

      // Save migrated data
      if (needsMigration) {
        await guildSettingsDoc.save();
        console.log(`✅ Migrated settings for guild ${id}`);
      }
    }

    return res.status(200).json({ 
      guild: {
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        owner: guild.owner
      },
      settings: guildSettingsDoc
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

    // Save settings to database (upsert: create if doesn't exist, update if exists)
    const updatedSettings = await GuildSettings.findOneAndUpdate(
      { guildId: id },
      { $set: pickEditableSettings(req.body) },
      { 
        new: true,
        upsert: true,
        runValidators: true
      }
    );

    return res.status(200).json({ success: true, settings: updatedSettings });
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
