import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import login from './api/auth/login.js';
import discordCallback from './api/auth/discord.js';
import logout from './api/auth/logout.js';
import guilds from './api/guilds.js';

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

// Guild endpoints too, which find their route from the address
app.all(['/api/guilds', '/api/guilds/*path'], guilds);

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
