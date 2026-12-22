import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

// STEP 2. Signatures are real so middleware can be wired now; token issuing,
// rotation and revocation are implemented in that step.
export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.accessSecret, { algorithms: ['HS256'] });
}

export function signAccessToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwt.accessSecret, {
    algorithm: 'HS256',
    expiresIn: `${env.jwt.accessTtlMinutes}m`,
  });
}
