import { Router, Request, Response } from 'express';
import { orgAuth } from '../middleware/orgAuth';

const router = Router();

// Minimal login endpoint - accepts email, returns basic session-style response
// (no auth logic, persistence, or tokens yet - just API contract)
// Now tenant-aware via orgAuth middleware (establishes org context)
router.post('/login', orgAuth, (req: Request, res: Response) => {
  const { email } = req.body;
  const org = (req as any).org; // Attached by orgAuth middleware

  // Basic validation (minimal, no external validators yet)
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Email is required' });
  }

  // Fake session response for contract (now includes org tenant context)
  const fakeSession = {
    id: 'session_' + Date.now(),
    email,
    orgId: org.id, // Tenant-aware
    orgName: org.name,
    expiresAt: new Date(Date.now() + 3600000).toISOString(), // 1 hour fake
  };

  res.json({
    message: 'Login successful',
    session: fakeSession,
  });
});

export default router;
