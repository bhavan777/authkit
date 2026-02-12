import { Request, Response, NextFunction } from 'express';
import fs from 'fs-extra';
import path from 'path';

// Minimal org auth middleware to establish tenant context
// Checks client credentials in headers (X-Client-ID, X-Client-Secret)
// Attaches org to req.org for downstream routes (future sessions/users)
const DATA_DIR = path.join(process.cwd(), 'data');
const ORGS_FILE = path.join(DATA_DIR, 'orgs.json');

// Simple load (dupe minimal from org route for now)
const loadOrgs = async (): Promise<any[]> => {
  if (await fs.pathExists(ORGS_FILE)) {
    return await fs.readJson(ORGS_FILE);
  }
  return [];
};

export const orgAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const clientId = req.headers['x-client-id'] as string;
    const clientSecret = req.headers['x-client-secret'] as string;

    if (!clientId || !clientSecret) {
      return res.status(401).json({ error: 'Client credentials required in headers (X-Client-ID, X-Client-Secret)' });
    }

    const orgs = await loadOrgs();
    const org = orgs.find(o => o.clientId === clientId && o.clientSecret === clientSecret);

    if (!org) {
      return res.status(401).json({ error: 'Invalid client credentials' });
    }

    // Attach minimal org context to request (tenant primitive)
    (req as any).org = {
      id: org.id,
      name: org.name,
      clientId: org.clientId,
    };

    next();
  } catch (error) {
    console.error('Org auth error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
};
