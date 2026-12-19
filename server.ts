import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  generateStylistSuggestions,
  generateTripPlan,
  getMapsConfig,
  normalizeAiHttpError,
} from './api/_lib/tripAi.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/maps-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getMapsConfig());
  });

  app.post('/api/ai/generate-trip', async (req, res) => {
    try {
      const trip = await generateTripPlan(req.body ?? {});
      res.json({ trip });
    } catch (err) {
      console.error('Express /api/ai/generate-trip error:', err);
      const { statusCode, message } = normalizeAiHttpError(err, 'itinerary');
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/stylist', async (req, res) => {
    try {
      const suggestions = await generateStylistSuggestions(req.body ?? {});
      res.json({ suggestions });
    } catch (err) {
      console.error('Express /api/ai/stylist error:', err);
      const { statusCode, message } = normalizeAiHttpError(err, 'stylist');
      res.status(statusCode).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripReady server running at http://localhost:${PORT}`);
  });
}

startServer();
