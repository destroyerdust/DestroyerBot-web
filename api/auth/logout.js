/**
 * Discord OAuth logout endpoint for clearing authentication cookies.
 * @module api/auth/logout
 */

import { corsMiddleware } from '../_lib/cors.js';
import { clearAuthCookies } from '../_lib/auth.js';

/**
 * Vercel serverless function handler for user logout.
 * Clears all authentication cookies and redirects to the home page.
 *
 * HTTP Method: GET
 *
 * Side effects:
 * - Clears discord_session cookie (HTTP-only)
 * - Clears discord_user cookie
 * - Clears discord_token cookie (HTTP-only)
 * - Redirects to the home page
 *
 * @async
 * @param {Object} req - Vercel serverless request object
 * @param {Object} res - Vercel serverless response object
 * @returns {Promise<void>} Sends 302 redirect after clearing cookies
 *
 * @example
 * // Request: GET /api/auth/logout
 * // Response: 302 Redirect to /
 * // Cookies cleared: discord_session, discord_user, discord_token
 */
async function handler(req, res) {
  // Clear cookies using shared utility
  clearAuthCookies(res);

  res.redirect('/');
}

export default corsMiddleware(handler);
