/**
 * Authentication utility functions for Discord OAuth session management.
 * Handles cookie management and authentication verification.
 * @module api/_lib/auth
 */

/** Attributes of the short-lived oauth_state cookie. Clearing it only works if Path matches. */
export const OAUTH_STATE_COOKIE_ATTRIBUTES = 'Path=/api/auth; HttpOnly; Secure; SameSite=Lax';

/**
 * Retrieves the Discord OAuth access token from HTTP-only cookies.
 * This token is used for making authenticated requests to the Discord API.
 *
 * @param {Object} req - The HTTP request object
 * @param {Object} [req.cookies] - Parsed cookies object
 * @param {string} [req.cookies.discord_token] - Discord OAuth access token
 * @returns {string|undefined} The Discord access token, or undefined if not present
 *
 * @example
 * const token = getAccessTokenFromCookies(req);
 * if (token) {
 *   // Make Discord API request with token
 * }
 */
export function getAccessTokenFromCookies(req) {
  return req.cookies?.discord_token;
}

/**
 * Requires a Discord access token on the request.
 * The token is not validated here: Discord validates it when getCachedUserGuilds uses it.
 * Never identify a user from any other cookie, because clients can forge them.
 *
 * @param {Object} req - The HTTP request object
 * @param {Object} [req.cookies] - Parsed cookies object
 * @returns {{token: string}} Object containing the access token
 * @throws {Error} Throws "Not authenticated" if the token is missing
 *
 * @example
 * try {
 *   const { token } = requireAuth(req);
 * } catch (error) {
 *   return res.status(401).json({ error: error.message });
 * }
 */
export function requireAuth(req) {
  const token = getAccessTokenFromCookies(req);

  if (!token) {
    throw new Error('Not authenticated');
  }

  return { token };
}

/**
 * Sets all authentication cookies for a logged-in user.
 * Creates two cookies:
 * - discord_user: Client-accessible cookie with user information for frontend
 * - discord_token: HTTP-only cookie with Discord OAuth access token
 *
 * Both have a 7-day expiration and use Secure and SameSite=Lax.
 * Also clears the oauth_state cookie, so each login state works once.
 *
 * @param {Object} res - The HTTP response object
 * @param {Object} userInfo - User information object to be stored in client-accessible cookie
 * @param {string} userInfo.id - Discord user ID
 * @param {string} userInfo.username - Discord username
 * @param {string} [userInfo.discriminator] - Discord discriminator (legacy)
 * @param {string} [userInfo.avatar] - Discord avatar hash
 * @param {string} [userInfo.email] - User's email address
 * @param {string} accessToken - Discord OAuth access token for API requests
 * @returns {void}
 *
 * @example
 * setAuthCookies(res, userInfo, accessToken);
 */
export function setAuthCookies(res, userInfo, accessToken) {
  res.setHeader('Set-Cookie', [
    `discord_user=${encodeURIComponent(JSON.stringify(userInfo))}; Path=/; Secure; SameSite=Lax; Max-Age=604800`,
    `discord_token=${accessToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`,
    `oauth_state=; ${OAUTH_STATE_COOKIE_ATTRIBUTES}; Max-Age=0`
  ]);
}

/**
 * Clears all authentication cookies, effectively logging out the user.
 * Sets Max-Age=0 to immediately expire all auth-related cookies.
 *
 * @param {Object} res - The HTTP response object
 * @returns {void}
 *
 * @example
 * // In logout handler
 * clearAuthCookies(res);
 * res.redirect('/');
 */
export function clearAuthCookies(res) {
  res.setHeader('Set-Cookie', [
    // No longer issued. Still cleared for logins made before it was removed.
    `discord_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    `discord_user=; Path=/; Secure; SameSite=Lax; Max-Age=0`,
    `discord_token=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
  ]);
}
