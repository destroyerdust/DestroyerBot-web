/**
 * Starts the Discord OAuth login.
 * @module api/auth/login
 */

import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import { OAUTH_STATE_COOKIE_ATTRIBUTES } from '../_lib/auth.js';

// Load environment variables for serverless functions
dotenv.config({ path: '.env.local' });

/**
 * Redirects to Discord with a random state, and stores the same state in a cookie.
 * The callback only accepts a login whose state matches the cookie, so an attacker
 * cannot sign someone in through a link they prepared.
 *
 * HTTP Method: GET
 *
 * @param {Object} req - Vercel serverless request object
 * @param {Object} res - Vercel serverless response object
 * @returns {void} Sends 302 redirect to Discord, or 500 if environment variables are missing
 */
export default function handler(req, res) {
  const clientId = process.env.DISCORD_CLIENT_ID;
  const redirectUri = process.env.DISCORD_REDIRECT_URI;

  if (!clientId || !redirectUri) {
    console.error('Missing Discord OAuth environment variables');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const state = randomBytes(32).toString('hex');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify email guilds',
    // Discord's default, consent, asks returning users to approve again
    prompt: 'none',
    state,
  });

  res.setHeader('Set-Cookie', `oauth_state=${state}; ${OAUTH_STATE_COOKIE_ATTRIBUTES}; Max-Age=600`);
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
}
