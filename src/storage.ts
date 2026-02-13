import fs from 'fs-extra';
import path from 'path';

// Centralized file-based storage with in-memory cache
// - Loads data to memory on startup
// - In-memory reads (fast)
// - Serialized atomic writes (queue to prevent race conditions)
// Behavior identical to previous duplicated helpers

const DATA_DIR = path.join(process.cwd(), 'data');
const ORGS_FILE = path.join(DATA_DIR, 'orgs.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

// In-memory stores
let orgs: any[] = [];
let users: any[] = [];
let sessions: any[] = [];

// Simple write lock for serialized atomic writes
let writeQueue: Promise<any> = Promise.resolve();
const enqueueWrite = (fn: () => Promise<void>) => {
  writeQueue = writeQueue.then(fn).catch(console.error);
  return writeQueue;
};

// Init: ensure dirs/files + load to memory
export const initStorage = async () => {
  await fs.ensureDir(DATA_DIR);

  // Orgs
  if (!await fs.pathExists(ORGS_FILE)) {
    await fs.writeJson(ORGS_FILE, []);
  }
  orgs = await fs.readJson(ORGS_FILE);

  // Users
  if (!await fs.pathExists(USERS_FILE)) {
    await fs.writeJson(USERS_FILE, []);
  }
  users = await fs.readJson(USERS_FILE);

  // Sessions
  if (!await fs.pathExists(SESSIONS_FILE)) {
    await fs.writeJson(SESSIONS_FILE, []);
  }
  sessions = await fs.readJson(SESSIONS_FILE);

  console.log('Storage initialized (in-memory cache loaded)');
};

// Getters (in-memory, fast reads)
export const getOrgs = () => [...orgs]; // copy to avoid mutation
export const getUsers = () => [...users];
export const getSessions = () => [...sessions];

// Setters (atomic serialized writes + update memory)
export const saveOrgs = async (newOrgs: any[]) => {
  orgs = [...newOrgs];
  await enqueueWrite(async () => {
    await fs.writeJson(ORGS_FILE, orgs, { spaces: 2 });
  });
};

export const saveUsers = async (newUsers: any[]) => {
  users = [...newUsers];
  await enqueueWrite(async () => {
    await fs.writeJson(USERS_FILE, users, { spaces: 2 });
  });
};

export const saveSessions = async (newSessions: any[]) => {
  sessions = [...newSessions];
  await enqueueWrite(async () => {
    await fs.writeJson(SESSIONS_FILE, sessions, { spaces: 2 });
  });
};
