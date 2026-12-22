import { logger } from './logger.js';

// Email is mocked: the reset link is written to the server log instead of being
// sent. Recorded in DECISIONS.md and SECURITY.md as a known gap.
export async function sendEmail({ to, subject, text }) {
  logger.info('mock email', { to, subject, text });
  return { mocked: true };
}
