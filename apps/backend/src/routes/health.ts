import { Router } from 'express';
import { isDatabaseConnected } from '../config/db.js';
import { sendSuccess } from '../utils/response.js';
import { checkAIHealth } from '../services/ai/geminiClient.js';

const router = Router();

router.get('/', async (_req, res) => {
  const isDbConnected = isDatabaseConnected();
  const dbState = isDbConnected ? 1 : 0;
  const ai = await checkAIHealth();

  return sendSuccess(res, {
    status: isDbConnected ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    services: {
      database: {
        connected: isDbConnected,
        state: dbState // 1 = connected
      },
      aiApi: {
        provider: ai.provider,
        reachable: ai.reachable
      }
    }
  });
});

export default router;
