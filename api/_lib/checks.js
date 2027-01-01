/**
 * Small checks for values that the dashboard sends.
 * @module api/_lib/checks
 */

import { callDiscord } from './discord.js';
import { UserError } from './userError.js';

const UNKNOWN_CHANNEL = 10003;

export const isBoolean = value => typeof value === 'boolean';
export const isString = value => typeof value === 'string';
export const isObject = value =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const isId = value => isString(value) && /^\d{1,20}$/.test(value);
export const isIdOrNull = value => value === null || isId(value);
export const isWholeNumber = (value, min, max) =>
  Number.isInteger(value) && value >= min && value <= max;

/**
 * Checks the fields that were sent, and leaves the others alone.
 *
 * @param {Object<string, Array<[Function, string]>>} rules - For each field, checks with the message
 *   for a value that fails
 * @param {Object} changes - Fields sent by the dashboard
 * @throws {UserError} With the message of the first check that fails
 */
export function checkFields(rules, changes) {
  for (const [field, checks] of Object.entries(rules)) {
    if (changes[field] === undefined) continue;
    const broken = checks.find(([isValid]) => !isValid(changes[field]));
    if (broken) throw new UserError(broken[1]);
  }
}

/** Whether the server has a channel. True when Discord can't tell, so an outage never blocks a save. */
export async function hasChannel(guildId, channelId) {
  try {
    return (await callDiscord('GET', `/channels/${channelId}`)).guild_id === guildId;
  } catch (error) {
    return error.code !== UNKNOWN_CHANNEL;
  }
}
