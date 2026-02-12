import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import fs from 'fs-extra';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { orgAuth } from '../middleware/orgAuth';

const router = Router();

// Reuse storage pattern (file-based JSON like orgs) for users + sessions
const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

// Init storage
const initStorage = async () => {
  await fs.ensureDir(DATA_DIR);
  if (!await fs.pathExists(USERS_FILE)) await fs.writeJson(USERS_FILE, []);
  if (!await fs.pathExists(SESSIONS_FILE)) await fs.writeJson(SESSIONS_FILE, []);
};

const loadUsers = async (): Promise<any[]> => {
  await initStorage();
  return await fs.readJson(USERS_FILE);
};

const saveUsers = async (users: any[]) => {
  await fs.writeJson(USERS_FILE, users, { spaces: 2 });
};

const loadSessions = async (): Promise<any[]> => {
  await initStorage();
  return await fs.readJson(SESSIONS_FILE);
};

const saveSessions = async (sessions: any[]) => {
  await fs.writeJson(SESSIONS_FILE, sessions, { spaces: 2 });
};

// Generate opaque tokens (no JWT - random strings for sessions)
const generateOpaqueTokens = () => {
  const accessToken = `at_${uuidv4()}`;
  const refreshToken = `rt_${uuidv4()}`;
  return { accessToken, refreshToken };
};

// POST /api/auth/signup - Create user + session (org-scoped)
router.post('/signup', orgAuth, async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    const org = (req as any).org;

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const users = await loadUsers();

    // Check if user exists in org
    if (users.some(u => u.email === email && u.orgId === org.id)) {
      return res.status(400).json({ error: 'User already exists in this org' });
    }

    // Hash + create user (with minimal org-scoped role for authz)
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = uuidv4();

    const newUser = {
      id: userId,
      email,
      passwordHash,
      orgId: org.id,
      role: 'member', // Default; 'admin' for elevated perms
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    await saveUsers(users);

    // Create explicit session record + opaque tokens
    const { accessToken, refreshToken } = generateOpaqueTokens();
    const expiresAt = new Date(Date.now() + 900000).toISOString(); // 15 min

    const sessions = await loadSessions();
    const newSession = {
      id: uuidv4(),
      userId,
      orgId: org.id,
      accessToken,
      refreshToken,
      expiresAt,
      createdAt: new Date().toISOString(),
    };
    sessions.push(newSession);
    await saveSessions(sessions);

    res.status(201).json({
      message: 'User signup successful',
      user: { id: userId, email, orgId: org.id, role: 'member' },
      session: {
        id: newSession.id,
        accessToken,
        refreshToken,
        expiresAt,
        tokenType: 'Bearer',
      },
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Upgraded login: creates real opaque session record (persisted, org-scoped)
router.post('/login', orgAuth, async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    const org = (req as any).org;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const users = await loadUsers();
    const user = users.find(u => u.email === email && u.orgId === org.id);

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Create explicit session + opaque tokens
    const { accessToken, refreshToken } = generateOpaqueTokens();
    const expiresAt = new Date(Date.now() + 900000).toISOString(); // 15 min

    const sessions = await loadSessions();
    const newSession = {
      id: uuidv4(),
      userId: user.id,
      orgId: org.id,
      accessToken,
      refreshToken,
      expiresAt,
      createdAt: new Date().toISOString(),
    };
    sessions.push(newSession);
    await saveSessions(sessions);

    res.json({
      message: 'Login successful',
      user: { id: user.id, email, orgId: org.id, role: user.role || 'member' },
      session: {
        id: newSession.id,
        accessToken,
        refreshToken,
        expiresAt,
        tokenType: 'Bearer',
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/refresh - Rotate tokens using refreshToken (minimal lifecycle)
router.post('/refresh', async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token required' });
    }

    let sessions = await loadSessions();
    const sessionIndex = sessions.findIndex(s => s.refreshToken === refreshToken);

    if (sessionIndex === -1) {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }

    const session = sessions[sessionIndex];

    // Basic expiry check
    if (new Date(session.expiresAt) < new Date()) {
      sessions.splice(sessionIndex, 1); // Cleanup expired
      await saveSessions(sessions);
      return res.status(401).json({ error: 'Session expired' });
    }

    // Rotate tokens (new opaque pair, extend expiry)
    const { accessToken: newAccess, refreshToken: newRefresh } = generateOpaqueTokens();
    const newExpiresAt = new Date(Date.now() + 900000).toISOString(); // 15 min

    sessions[sessionIndex] = {
      ...session,
      accessToken: newAccess,
      refreshToken: newRefresh,
      expiresAt: newExpiresAt,
    };
    await saveSessions(sessions);

    res.json({
      message: 'Tokens rotated successfully',
      session: {
        id: sessions[sessionIndex].id,
        accessToken: newAccess,
        refreshToken: newRefresh,
        expiresAt: newExpiresAt,
        tokenType: 'Bearer',
      },
    });
  } catch (error) {
    console.error('Refresh error:', error);
    res.status(500).json({ error: 'Refresh failed' });
  }
});

// POST /api/auth/logout - Revoke session (minimal)
router.post('/logout', async (req: Request, res: Response) => {
  try {
    const { refreshToken } = req.body; // Or accessToken, minimal use refresh

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token required' });
    }

    let sessions = await loadSessions();
    const sessionIndex = sessions.findIndex(s => s.refreshToken === refreshToken);

    if (sessionIndex !== -1) {
      sessions.splice(sessionIndex, 1); // Revoke by removal
      await saveSessions(sessions);
    }

    res.json({ message: 'Logout successful (session revoked)' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// Minimal role-based authz (org-scoped, hardcoded perms map)
const ROLE_PERMISSIONS: Record<string, string[]> = {
  member: ['read:users', 'read:orgs'], // Basic
  admin: ['read:users', 'write:users', 'read:orgs', 'write:orgs', 'admin:actions'], // Elevated
};

// Central authorize endpoint: checks if user (via accessToken) can do action
// Now uses orgAuth middleware + org match to prevent cross-org session reuse
// Returns allowed: bool + details (minimal authz contract)
router.post('/authorize', orgAuth, async (req: Request, res: Response) => {
  try {
    const { accessToken, action } = req.body;

    if (!accessToken || !action) {
      return res.status(400).json({ error: 'Access token and action required' });
    }

    const sessions = await loadSessions();
    const session = sessions.find(s => s.accessToken === accessToken);

    if (!session || new Date(session.expiresAt) < new Date()) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    const users = await loadUsers();
    const user = users.find(u => u.id === session.userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Explicit org match via orgAuth middleware to prevent cross-org session reuse
    const reqOrg = (req as any).org;
    if (session.orgId !== reqOrg.id || user.orgId !== reqOrg.id) {
      return res.status(403).json({ error: 'Session does not belong to this organization' });
    }

    // Check role perms (org-scoped)
    const allowedActions = ROLE_PERMISSIONS[user.role] || [];
    const isAllowed = allowedActions.includes(action);

    res.json({
      allowed: isAllowed,
      user: { id: user.id, role: user.role, orgId: user.orgId },
      action,
      reason: isAllowed ? 'Permission granted' : 'Insufficient permissions',
    });
  } catch (error) {
    console.error('Authorize error:', error);
    res.status(500).json({ error: 'Authorization check failed' });
  }
});

export default router;


