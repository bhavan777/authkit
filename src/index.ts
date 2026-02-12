import express from 'express';
import cors from 'cors';
import env from './config/env.js';
import healthRouter from './routes/health.js';

const app = express();
const PORT = env.PORT;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/health', healthRouter);

// Basic root endpoint
app.get('/', (req, res) => {
  res.json({ message: 'Welcome to Authkit API' });
});

app.listen(PORT, () => {
  console.log(`Authkit server running on port ${PORT} in ${env.NODE_ENV} mode`);
});

export default app;
