/**
 * middleware/requireAuth.js
 *
 * Express middleware that enforces Firebase Authentication on protected routes.
 * - Verifies the Bearer ID token via Firebase Admin SDK.
 * - Attaches req.uid (verified UID) for downstream quota/authz checks.
 * - Never trusts a UID, role, quota, or subscription status from the request body.
 * - Rejects missing, malformed, expired, or revoked tokens.
 */

import crypto from 'crypto';
import { verifyAuthToken, logSecurityEvent } from '../firebaseAdmin.js';

/**
 * Derives a stable, tamper-resistant HMAC identifier for anonymous guest requests
 * based on client IP to prevent quota multiplication via UID recycling.
 */
export function getAnonymousQuotaIdentifier(req) {
  let rawIp = req.ip || req.connection?.remoteAddress || req.socket?.remoteAddress || '127.0.0.1';
  if (typeof rawIp === 'string') {
    if (rawIp.startsWith('::ffff:')) rawIp = rawIp.substring(7);
    if (rawIp === '::1' || rawIp === 'localhost') rawIp = '127.0.0.1';
  } else {
    rawIp = '127.0.0.1';
  }
  const isTestEnv = process.env.NODE_ENV === 'test' || process.argv.some(arg => arg.includes('--test') || arg.endsWith('.test.js'));
  const secret = process.env.IP_QUOTA_HMAC_KEY || process.env.SESSION_SECRET || (isTestEnv ? 'neobranium_test_only_anon_hmac_key' : null);
  if (!secret) {
    throw new Error('Server misconfiguration: IP_QUOTA_HMAC_KEY or SESSION_SECRET must be set.');
  }
  return crypto.createHmac('sha256', secret).update(rawIp).digest('hex').slice(0, 32);
}

function createAuthMiddleware({ checkRevoked = false } = {}) {
  return async function authMiddleware(req, res, next) {
    try {
      const decoded = await verifyAuthToken(req, checkRevoked ? { checkRevoked: true } : undefined);
      req.uid = decoded.uid;  // Verified server-side — never set from client body
      req.decodedToken = decoded;
      req.isGuest = decoded.firebase?.sign_in_provider === 'anonymous';
      req.quotaUid = req.isGuest ? `anon_quota:${getAnonymousQuotaIdentifier(req)}` : req.uid;
      next();
    } catch (err) {
      const ip = req.ip || 'unknown';
      const path = req.path;

      const msg = err.message || '';
      const errCode = err.code || '';
      let status = 401;
      let code = 'UNAUTHORIZED';

      if (msg.includes('Service Unavailable')) {
        status = 503;
        code = 'SERVICE_UNAVAILABLE';
      } else if (errCode === 'auth/id-token-revoked' || msg.includes('revoked') || msg.includes('TOKEN_REVOKED')) {
        status = 401;
        code = 'TOKEN_REVOKED';
      } else if (errCode === 'auth/id-token-expired' || msg.includes('expired') || msg.includes('TOKEN_EXPIRED')) {
        status = 401;
        code = 'TOKEN_EXPIRED';
      }

      logSecurityEvent('auth_failure', {
        ip,
        path,
        code,
        reason: msg.slice(0, 120)
      });

      return res.status(status).json({
        error: 'Authentication required',
        code
      });
    }
  };
}

/**
 * Middleware: require a valid Firebase ID token.
 * Usage: app.post('/api/protected', requireAuth, handler)
 */
export const requireAuth = createAuthMiddleware({ checkRevoked: false });

/**
 * Middleware: require a valid, non-revoked Firebase ID token.
 * Use on sensitive or state-changing operations (e.g. profile deletion, email verification).
 */
export const requireStrictAuth = createAuthMiddleware({ checkRevoked: true });

export function requireAccountAuth(req, res, next) {
  if (typeof req.uid !== 'string' || req.uid.length === 0) {
    return res.status(401).json({
      success: false,
      error: 'Sign in to a full account to use this feature.',
      code: 'AUTHENTICATION_REQUIRED'
    });
  }
  if (req.isGuest === true) {
    return res.status(403).json({
      success: false,
      error: 'Create or sign in to a full account to use this feature.',
      code: 'ACCOUNT_REQUIRED'
    });
  }
  return next();
}

/**
 * Middleware: require a valid Firebase ID token AND email verification.
 * Use on high-value operations (e.g. AI features) to prevent throwaway accounts.
 * Email verification gate is commented out by default; uncomment to enable.
 */
export async function requireVerifiedAuth(req, res, next) {
  try {
    const decoded = await verifyAuthToken(req);
    req.uid = decoded.uid;
    req.decodedToken = decoded;
    req.isGuest = decoded.firebase?.sign_in_provider === 'anonymous';

    // Uncomment to enforce email verification for AI features:
    // if (!decoded.email_verified) {
    //   return res.status(403).json({
    //     error: 'Email verification required',
    //     code: 'EMAIL_NOT_VERIFIED'
    //   });
    // }

    next();
  } catch (err) {
    const ip = req.ip || 'unknown';
    logSecurityEvent('auth_failure', {
      ip,
      path: req.path,
      reason: (err.message || '').slice(0, 120)
    });
    return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
  }
}
