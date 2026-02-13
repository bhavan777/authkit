import express from 'express';
import cors from 'cors';
import env from './config/env';
import healthRouter from './routes/health';
import authRouter from './routes/auth';
import orgRouter from './routes/org';
import { initStorage } from './storage';

const app = express();
const PORT = env.PORT;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/orgs', orgRouter);

// Basic root endpoint
app.get('/', (req: express.Request, res: express.Response) => {
  res.json({ message: 'Welcome to Authkit API' });
});

// Async startup with storage init
const startServer = async () => {
  await initStorage(); // Central load to memory
  app.listen(PORT, () => {
    console.log(`Authkit server running on port ${PORT} in ${env.NODE_ENV} mode`);
  });
};

startServer().catch(console.error);

export default app;
