/**
 * @module api/_lib/userError
 */

/** A problem to show to the user, with the HTTP status to send. */
export class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
