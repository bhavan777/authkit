import { Request, Response, NextFunction } from 'express';
import { getOrgs } from '../storage';

// Minimal org auth middleware to establish tenant context
// Checks client credentials in headers (X-Client-ID, X-Client-Secret)
// Attaches org to req.org for downstream routes (future sessions/users)

export const orgAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const clientId = req.headers['x-client-id'] as string;
    const clientSecret = req.headers['x-client-secret'] as string;

    if (!clientId || !clientSecret) {
      return res.status(401).json({ error: 'Client credentials required in headers (X-Client-ID, X-Client-Secret)' });
    }

    // Use centralized in-memory storage (no dup load)
    const orgs = getOrgs();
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
