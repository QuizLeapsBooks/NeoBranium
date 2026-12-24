import express from 'express';
import { requireAuth, requireAccountAuth } from '../middleware/requireAuth.js';
import { createNeoExamAnalyticsService } from '../services/neoExamAnalyticsService.js';

function boundedFilter(req) {
  return {
    subject: String(req.query.subject || 'all').slice(0, 80),
    chapter: String(req.query.chapter || 'all').slice(0, 120),
    category: String(req.query.category || 'all').slice(0, 80),
    dateFrom: /^\d{4}-\d{2}-\d{2}$/.test(req.query.dateFrom || '') ? req.query.dateFrom : null,
    dateTo: /^\d{4}-\d{2}-\d{2}$/.test(req.query.dateTo || '') ? req.query.dateTo : null,
    search: String(req.query.search || '').trim().slice(0, 120),
    sort: req.query.sort === 'oldest' ? 'oldest' : 'recent',
    repeated: req.query.repeated === 'true' || req.query.repeated === true,
    page: Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1)),
    limit: Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 20))
  };
}

export function createNeoExamRouter({ firestore }) {
  const router = express.Router();
  const service = firestore ? createNeoExamAnalyticsService({ firestore }) : null;

  router.use((req, res, next) => {
    if (!service) {
      return res.status(503).json({
        success: false,
        error: 'NeoExam analytics storage is temporarily unavailable.'
      });
    }
    return next();
  });

  router.use(requireAuth, requireAccountAuth);

  router.get('/overview', async (req, res) => {
    try {
      return res.json(await service.getOverview(req.uid, boundedFilter(req)));
    } catch (error) {
      console.error('[NeoExam Analytics] Overview failed:', error.message);
      return res.status(500).json({ success: false, error: 'Unable to load NeoExam overview.' });
    }
  });

  router.get('/mistakes', async (req, res) => {
    try {
      return res.json(await service.getMistakes(req.uid, boundedFilter(req)));
    } catch (error) {
      console.error('[NeoExam Analytics] Mistakes failed:', error.message);
      return res.status(500).json({ success: false, error: 'Unable to load NeoExam mistakes.' });
    }
  });

  router.get('/mistakes/repeated', async (req, res) => {
    try {
      return res.json(await service.getRepeatedMistakes(req.uid));
    } catch (error) {
      console.error('[NeoExam Analytics] Repeated mistakes failed:', error.message);
      return res.status(500).json({ success: false, error: 'Unable to load repeated mistakes.' });
    }
  });

  router.get('/recommendations', async (req, res) => {
    try {
      return res.json(await service.getRecommendations(req.uid));
    } catch (error) {
      console.error('[NeoExam Analytics] Recommendations failed:', error.message);
      return res.status(500).json({ success: false, error: 'Unable to load NeoExam recommendations.' });
    }
  });

  router.get('/paper/:paperId', async (req, res) => {
    try {
      return res.json(await service.getPaper(req.uid, String(req.params.paperId || '')));
    } catch (error) {
      if (error.status === 404) {
        return res.status(404).json({ success: false, error: 'Evaluated paper not found.' });
      }
      return res.status(400).json({ success: false, error: 'Invalid paper identifier.' });
    }
  });

  router.put('/mistakes/:mistakeId/review', async (req, res) => {
    try {
      if (typeof req.body?.reviewed !== 'boolean') {
        return res.status(400).json({ success: false, error: 'Reviewed must be true or false.' });
      }
      return res.json(await service.setMistakeReview(req.uid, String(req.params.mistakeId || ''), req.body.reviewed));
    } catch (error) {
      if (error.status === 404) {
        return res.status(404).json({ success: false, error: 'Mistake record not found.' });
      }
      return res.status(400).json({ success: false, error: 'Unable to update mistake review status.' });
    }
  });

  return router;
}
