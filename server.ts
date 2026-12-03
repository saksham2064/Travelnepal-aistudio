import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  SEED_DESTINATIONS,
  SEED_BUSINESSES,
  SEED_REPORTS,
  searchAndRankDestinations,
  calculateTransparentCostEstimate,
  type CurrencyCode,
} from './src/data/nepalData.ts';
import {
  fetchLiveNepalWeather,
  generateRecommendationExplanation,
  generateStructuredItinerary,
  getAiProviderStatus,
  runTravelAssistant,
} from './server/aiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (preserving iframe compatibility for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Rate limiting on API routes
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again shortly.' },
  });

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI rate limit reached. Please wait a moment before sending another request.' },
  });

  app.use('/api/v1/', apiLimiter);
  app.use('/api/v1/ai/', aiLimiter);

  // Health & Provider Status (never exposes secrets)
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'Nepal AI Travel Companion API',
      version: 'v1',
      ai: getAiProviderStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Destinations Search & Discovery API
  app.get('/api/v1/destinations', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const region = typeof req.query.region === 'string' ? req.query.region : 'all';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const budgetTier = typeof req.query.budget === 'string' ? req.query.budget : 'all';
    const climate = typeof req.query.climate === 'string' ? req.query.climate : 'all';
    const season = typeof req.query.season === 'string' ? req.query.season : 'all';
    const sortBy = (typeof req.query.sort === 'string' ? req.query.sort : 'relevance') as
      | 'relevance'
      | 'rating'
      | 'popularity'
      | 'cost_asc'
      | 'cost_desc';
    const interests =
      typeof req.query.interests === 'string' && req.query.interests.trim()
        ? req.query.interests.split(',').slice(0, 15)
        : [];
    const maxDays = req.query.maxDays ? Number(req.query.maxDays) : undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(24, Math.max(1, Number(req.query.pageSize) || 12));

    const results = searchAndRankDestinations(SEED_DESTINATIONS, {
      query,
      region,
      category,
      budgetTier,
      climate,
      season,
      interests,
      maxDays: Number.isFinite(maxDays) ? maxDays : undefined,
      sortBy,
    });

    const startIdx = (page - 1) * pageSize;
    res.json({
      total: results.length,
      page,
      pageSize,
      items: results.slice(startIdx, startIdx + pageSize),
    });
  });

  app.get('/api/v1/destinations/:slug', (req, res) => {
    const dest = SEED_DESTINATIONS.find((d) => d.slug === req.params.slug);
    if (!dest) {
      return res.status(404).json({ error: 'Destination not found' });
    }
    const nearby = SEED_DESTINATIONS.filter((d) => dest.nearbySlugs.includes(d.slug));
    const businesses = SEED_BUSINESSES.filter((b) => b.destinationSlug === dest.slug);
    const reports = SEED_REPORTS.filter((r) => r.targetSlug === dest.slug);
    return res.json({ destination: dest, nearby, businesses, reports });
  });

  // Live Weather API (Open-Meteo, Nepal coordinate bounds validated)
  app.get('/api/v1/weather', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const name = typeof req.query.name === 'string' ? req.query.name.slice(0, 80) : 'Nepal';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 26.0 || lat > 31.0 || lng < 80.0 || lng > 89.0) {
      return res.status(400).json({ error: 'Invalid Nepal coordinates (lat 26–31, lng 80–89 required).' });
    }

    try {
      const data = await fetchLiveNepalWeather(lat, lng, name);
      return res.json(data);
    } catch (error) {
      console.error('Weather API error:', error);
      return res.status(502).json({
        error: 'Unable to fetch live meteorological forecast right now. Rely on seasonal climate guidance below.',
      });
    }
  });

  // Transparent Cost & Travel Time Estimator
  const CostEstimateRequestSchema = z.object({
    destinationSlugs: z.array(z.string().max(100)).max(12).default([]),
    days: z.number().int().min(1).max(30).default(5),
    travelers: z.number().int().min(1).max(20).default(2),
    currency: z.enum(['NPR', 'USD', 'EUR', 'GBP', 'INR', 'AUD']).default('USD'),
    includeGuide: z.boolean().default(false),
    startLocation: z.string().max(100).optional(),
  });

  app.post('/api/v1/estimates/cost-time', (req, res) => {
    const parsed = CostEstimateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid cost estimate parameters', details: parsed.error.flatten() });
    }
    const result = calculateTransparentCostEstimate({
      destinationSlugs: parsed.data.destinationSlugs,
      days: parsed.data.days,
      travelers: parsed.data.travelers,
      currency: parsed.data.currency as CurrencyCode,
      includeGuide: parsed.data.includeGuide,
      startLocation: parsed.data.startLocation,
    });
    return res.json(result);
  });

  // AI Personalized Recommendations Explanation
  const RecommendationSchema = z.object({
    queryText: z.string().max(500).default(''),
    budgetTier: z.string().max(30).optional(),
    days: z.number().int().min(1).max(30).optional(),
    interests: z.array(z.string().max(50)).max(20).optional(),
    season: z.string().max(30).optional(),
  });

  app.post('/api/v1/ai/recommendations', async (req, res) => {
    const parsed = RecommendationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid recommendation query' });
    }
    try {
      const data = await generateRecommendationExplanation(parsed.data);
      return res.json(data);
    } catch (error) {
      console.error('AI recommendation error:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'AI recommendation service is temporarily unavailable.',
      });
    }
  });

  // AI Itinerary Generation & Single-Day Regeneration
  const ItineraryRequestSchema = z.object({
    title: z.string().min(2).max(120),
    startLocation: z.string().min(2).max(100),
    destinationSlugs: z.array(z.string().max(100)).max(12).default([]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    travelers: z.number().int().min(1).max(20),
    budgetTier: z.enum(['budget', 'mid-range', 'luxury']),
    interests: z.array(z.string().max(50)).max(20).default([]),
    travelStyle: z.string().max(60).default('Balanced'),
    transportPref: z.string().max(60).default('Private Car / Domestic Flight'),
    accommodationPref: z.string().max(60).default('Boutique Hotel / Teahouse'),
    specialRequirements: z.string().max(400).optional(),
    regenerateDayNumber: z.number().int().min(1).max(14).optional(),
    existingDays: z.array(z.any()).max(30).optional(),
  });

  app.post('/api/v1/ai/itinerary', async (req, res) => {
    const parsed = ItineraryRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid itinerary request parameters', details: parsed.error.flatten() });
    }
    if (new Date(parsed.data.endDate) < new Date(parsed.data.startDate)) {
      return res.status(400).json({ error: 'End date must be on or after start date.' });
    }
    try {
      const itinerary = await generateStructuredItinerary(parsed.data);
      return res.json(itinerary);
    } catch (error) {
      console.error('AI itinerary error:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to generate itinerary. Please try again.',
      });
    }
  });

  // AI Travel Assistant with Backend Tools
  const AssistantRequestSchema = z.object({
    message: z.string().min(1).max(1500),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(3000),
        })
      )
      .max(20)
      .default([]),
    userContext: z
      .object({
        interests: z.array(z.string().max(50)).max(25).optional(),
        budgetTier: z.string().max(30).optional(),
        travelersCount: z.number().int().min(1).max(50).optional(),
        selectedDestinationSlug: z.string().max(100).nullable().optional(),
        activeTrip: z.any().nullable().optional(),
      })
      .optional(),
  });

  app.post('/api/v1/ai/assistant', async (req, res) => {
    const parsed = AssistantRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid assistant message payload' });
    }
    try {
      const result = await runTravelAssistant(parsed.data);
      return res.json(result);
    } catch (error) {
      console.error('AI assistant error:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Travel assistant is temporarily unavailable.',
      });
    }
  });

  // Ensure unknown /api/* routes always return JSON instead of SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global JSON error handler for API requests
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api')) {
      console.error('Unhandled API error:', err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Internal server error',
      });
    }
    return next(err);
  });

  // Vite middleware (development) or static files (production)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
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
    console.log(`Nepal AI Travel Companion server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
