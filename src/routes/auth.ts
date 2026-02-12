import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import fs from 'fs-extra';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import env from '../config/env';
import { orgAuth } from '../middleware/orgAuth';

const router = Router();

// Reuse storage pattern (file-based JSON like orgs)
const DATA_DIR = path.join(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// Init users storage
const initUsersStorage = async () => {
  await fs.ensureDir(DATA_DIR);
  if (!await fs.pathExists(USERS_FILE)) {
    await fs.writeJson(USERS_FILE, []);
  }
};

const loadUsers = async (): Promise<any[]> => {
  await initUsersStorage();
  return await fs.readJson(USERS_FILE);
};

const saveUsers = async (users: any[]) => {
  await fs.writeJson(USERS_FILE, users, { spaces: 2 });
};

// Generate JWT tokens (minimal, scoped to org/user)
const generateTokens = (userId: string, orgId: string, email: string) => {
  const accessToken = jwt.sign(
    { userId, orgId, email, type: 'access' },
    env.JWT_SECRET,
    { expiresIn: '15m' }
  );
  const refreshToken = jwt.sign(
    { userId, orgId, email, type: 'refresh' },
    env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  return { accessToken, refreshToken };
};

// POST /api/auth/signup - Create user (org-scoped via creds)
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

    // Hash password + create user (minimal, org-scoped)
    const passwordHash = await bcrypt.hash(password, 10);
    const userId = uuidv4();

    const newUser = {
      id: userId,
      email,
      passwordHash,
      orgId: org.id,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    await saveUsers(users);

    // Generate initial tokens/session
    const { accessToken, refreshToken } = generateTokens(userId, org.id, email);

    res.status(201).json({
      message: 'User signup successful',
      user: { id: userId, email, orgId: org.id },
      session: {
        accessToken,
        refreshToken,
        expiresIn: 900, // 15 min in seconds
        tokenType: 'Bearer',
      },
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// Upgraded login: now creates real org-scoped sessions/tokens (JWT)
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

    // Generate real tokens for session
    const { accessToken, refreshToken } = generateTokens(user.id, org.id, email);

    res.json({
      message: 'Login successful',
      user: { id: user.id, email, orgId: org.id },
      session: {
        accessToken,
        refreshToken,
        expiresIn: 900, // 15 min
        tokenType: 'Bearer',
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

export default router;

