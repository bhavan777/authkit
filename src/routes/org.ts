import { Router, Request, Response } from 'express';
import fs from 'fs-extra';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';

const router = Router();

// Minimal file-based storage for orgs (JSON file as tenant primitive)
// Stored in ./data/orgs.json for persistence (no DB yet)
const DATA_DIR = path.join(process.cwd(), 'data');
const ORGS_FILE = path.join(DATA_DIR, 'orgs.json');

// Ensure data dir and file exist
const initStorage = async () => {
  await fs.ensureDir(DATA_DIR);
  if (!await fs.pathExists(ORGS_FILE)) {
    await fs.writeJson(ORGS_FILE, []);
  }
};

// Helper to load/save orgs (simple in-memory via file)
const loadOrgs = async (): Promise<any[]> => {
  await initStorage();
  return await fs.readJson(ORGS_FILE);
};

const saveOrgs = async (orgs: any[]) => {
  await fs.writeJson(ORGS_FILE, orgs, { spaces: 2 });
};

// POST /api/orgs - Create new org and return client credentials
// Minimal org structure for tenant primitive (future auth flows)
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Organization name is required' });
    }

    const orgs = await loadOrgs();

    // Generate minimal org with client creds
    const orgId = uuidv4();
    const clientId = `client_${uuidv4().slice(0, 8)}`;
    const clientSecret = `secret_${uuidv4()}`; // Fake secret (change in prod)

    const newOrg = {
      id: orgId,
      name: name.trim(),
      clientId,
      clientSecret, // Note: In real, hash/never expose fully
      createdAt: new Date().toISOString(),
    };

    orgs.push(newOrg);
    await saveOrgs(orgs);

    // Return org + credentials (minimal response for onboarding)
    res.status(201).json({
      message: 'Organization created successfully',
      org: {
        id: newOrg.id,
        name: newOrg.name,
        createdAt: newOrg.createdAt,
      },
      clientCredentials: {
        clientId: newOrg.clientId,
        clientSecret: newOrg.clientSecret, // Securely handle in real impl
      },
    });
  } catch (error) {
    console.error('Org creation error:', error);
    res.status(500).json({ error: 'Failed to create organization' });
  }
});

export default router;
