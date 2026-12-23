import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  appUser?: AuthUser;
}

function getAdminEmails(): string[] {
  const envRaw = process.env['ADMIN_EMAILS'] || '';
  const configured = envRaw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  // Owner bootstrap email configured when app was created
  const defaultOwner = 'mohagowdam@gmail.com';
  return Array.from(new Set([...configured, defaultOwner]));
}

export async function syncAppUser(decoded: DecodedIdToken): Promise<AuthUser> {
  const email = (decoded.email || '').trim().toLowerCase();
  const name = (decoded.name || '').trim() || email.split('@')[0] || 'User';
  const isBootstrapAdmin = email ? getAdminEmails().includes(email) : false;

  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing.length > 0) {
      const current = existing[0];
      const nextRole = isBootstrapAdmin ? 'admin' : current.role;
      if (current.email !== email || current.name !== name || current.role !== nextRole) {
        const updated = await db
          .update(users)
          .set({ email, name, role: nextRole })
          .where(eq(users.id, current.id))
          .returning();
        return updated[0];
      }
      return current;
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        name,
        role: isBootstrapAdmin ? 'admin' : 'customer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, name },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Authentication sync failed. Please try again later.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.appUser = await syncAppUser(decoded);
    next();
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.appUser || (req.appUser.role !== 'admin' && req.appUser.role !== 'staff')) {
      res.status(403).json({
        error: 'Access denied. Admin privileges are required to access this resource.',
      });
      return;
    }
    next();
  });
};
