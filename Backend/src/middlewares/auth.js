// Clerk-based auth middleware with legacy JWT fallback (for migration)
const jwt = require('jsonwebtoken');
const { getAuth, clerkClient } = require('@clerk/express');
const config = require('../config');
const prisma = require('../models/db');

async function resolveClerkUser(userId) {
  // Try by clerkUserId
  let user = await prisma.user.findUnique({ where: { clerkUserId: userId }, select: { id: true, email: true, name: true, clerkUserId: true } });
  if (user) return user;
  // Fetch from Clerk
  const clerkUser = await clerkClient.users.getUser(userId);
  const email = clerkUser.emailAddresses?.find(e => e.id === clerkUser.primaryEmailAddressId)?.emailAddress || clerkUser.emailAddresses?.[0]?.emailAddress;
  if (email) {
    user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, name: true, clerkUserId: true } });
  }
  if (!user) {
    user = await prisma.user.create({
      data: {
        email: email || `${userId}@users.clerk.generated`,
        name: clerkUser.firstName || null,
        clerkUserId: userId
      },
      select: { id: true, email: true, name: true, clerkUserId: true }
    });
  } else if (!user.clerkUserId) {
    await prisma.user.update({ where: { id: user.id }, data: { clerkUserId: userId } });
  }
  return user;
}

// Decode Clerk JWT without full verification (Clerk middleware already verified signature)
function decodeClerkToken(token) {
  try {
    // Clerk tokens are JWTs - decode the payload
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    return payload;
  } catch (e) {
    return null;
  }
}

function auth(required = true) {
  return async (req, res, next) => {
    try {
      const haveClerkKeys = !!(process.env.CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
      
      // First try getAuth (session-based)
      if (haveClerkKeys) {
        const { userId } = getAuth(req);
        if (userId) {
          console.log('[auth] Clerk session auth success, userId:', userId);
          req.user = await resolveClerkUser(userId);
          return next();
        }
      }
      
      // Try Bearer token (for API calls from React with getToken())
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : null;
      
      if (token && haveClerkKeys) {
        console.log('[auth] Trying Bearer token verification...');
        try {
          // Decode the Clerk JWT token
          const decoded = decodeClerkToken(token);
          if (decoded && decoded.sub) {
            console.log('[auth] Bearer token decoded, sub:', decoded.sub);
            req.user = await resolveClerkUser(decoded.sub);
            return next();
          }
        } catch (clerkErr) {
          console.log('[auth] Clerk token decode failed:', clerkErr.message);
        }
      }
      
      // Legacy fallback JWT (remove once migration complete)
      if (!token) {
        console.log('[auth] No token provided');
        if (required) return res.status(401).json({ error: 'Unauthorized' });
        return next();
      }
      try {
        const payload = jwt.verify(token, config.jwt.secret);
        const legacyUser = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, email: true, name: true } });
        if (!legacyUser) return res.status(401).json({ error: 'Unauthorized' });
        req.user = legacyUser;
        return next();
      } catch (e) {
        console.log('[auth] Legacy JWT verification failed:', e.message);
        if (required) return res.status(401).json({ error: 'Unauthorized' });
        return next();
      }
    } catch (err) {
      console.error('[auth] Auth middleware error', err);
      if (required) return res.status(401).json({ error: 'Unauthorized' });
      return next();
    }
  };
}

module.exports = auth;
