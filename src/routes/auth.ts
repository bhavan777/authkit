import { Router, Request, Response } from 'express';

const router = Router();

// Minimal login endpoint - accepts email, returns basic session-style response
// (no auth logic, persistence, or tokens yet - just API contract)
router.post('/login', (req: Request, res: Response) => {
  const { email } = req.body;

  // Basic validation (minimal, no external validators yet)
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Email is required' });
  }

  // Fake session response for contract
  const fakeSession = {
    id: 'session_' + Date.now(),
    email,
    expiresAt: new Date(Date.now() + 3600000).toISOString(), // 1 hour fake
  };

  res.json({
    message: 'Login successful',
    session: fakeSession,
  });
});

export default router;
