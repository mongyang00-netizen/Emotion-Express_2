import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { evaluateSpeakingFeedback, evaluateWritingFeedback } from './server/aiFeedback.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/speaking/feedback', async (req, res) => {
    try {
      const { missionId, transcript, failureCount } = req.body ?? {};
      const result = await evaluateSpeakingFeedback({ missionId, transcript, failureCount });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid speaking feedback request';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/writing/feedback', async (req, res) => {
    try {
      const { sceneId, sentence } = req.body ?? {};
      const result = await evaluateWritingFeedback({ sceneId, sentence });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid writing feedback request';
      res.status(400).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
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
    console.log(`Emotion Express server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
