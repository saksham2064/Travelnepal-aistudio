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
  analyzeUploadedTravelNotes,
  checkServerOllamaStatus,
  fetchLiveNepalWeather,
  generateRecommendationExplanation,
  generateStructuredItinerary,
  getAiProviderStatus,
  runTravelAssistant,
  streamAssistantResponse,
  type AssistantStreamEvent,
} from './server/aiService.ts';
import {
  CREDIT_COSTS,
  PRO_PRICING,
  WALLET_CONSTANTS,
  detectRegionCurrency,
} from './src/lib/billingConfig.ts';
import {
  checkAiCreditAccess,
  getGuestRemaining,
} from './server/creditService.ts';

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

  // Backend Ollama Status Check (server-side probe to server-configured OLLAMA_BASE_URL only)
  app.get('/api/v1/ollama/status', async (_req, res) => {
    const status = await checkServerOllamaStatus();
    res.json(status);
  });

  // Geo-Targeted Pricing & Gateway Readiness (never exposes secrets)
  app.get('/api/v1/billing/region', (req, res) => {
    const countryHeader =
      (typeof req.headers['x-appengine-country'] === 'string' && req.headers['x-appengine-country']) ||
      (typeof req.headers['cf-ipcountry'] === 'string' && req.headers['cf-ipcountry']) ||
      (typeof req.headers['x-vercel-ip-country'] === 'string' && req.headers['x-vercel-ip-country']) ||
      null;
    const tz =
      typeof req.query.tz === 'string'
        ? req.query.tz.slice(0, 80)
        : typeof req.headers['x-user-timezone'] === 'string'
          ? req.headers['x-user-timezone'].slice(0, 80)
          : null;
    const locale =
      typeof req.query.locale === 'string'
        ? req.query.locale.slice(0, 60)
        : typeof req.headers['accept-language'] === 'string'
          ? req.headers['accept-language'].slice(0, 60)
          : null;

    const detected = detectRegionCurrency({
      countryHeader,
      timezone: tz,
      locale,
    });

    res.json({
      currency: detected.currency,
      detectedBy: detected.detectedBy,
      pricing: PRO_PRICING,
      guestRemaining: getGuestRemaining(req),
      guestLimit: WALLET_CONSTANTS.GUEST_FREE_ACTIONS,
      creditCosts: CREDIT_COSTS,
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

  // AI Personalized Recommendations Explanation (1 credit)
  const RecommendationSchema = z.object({
    queryText: z.string().max(500).default(''),
    budgetTier: z.string().max(30).optional(),
    days: z.number().int().min(1).max(30).optional(),
    interests: z.array(z.string().max(50)).max(20).optional(),
    season: z.string().max(30).optional(),
    priority: z.boolean().optional(),
  });

  app.post('/api/v1/ai/recommendations', async (req, res) => {
    const parsed = RecommendationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid recommendation query' });
    }

    const gate = await checkAiCreditAccess(req, {
      cost: CREDIT_COSTS.STANDARD_RECOMMENDATION,
      requestPriority: parsed.data.priority,
      featureName: 'AI Recommendations',
    });
    if (!gate.ok) {
      return res.status(gate.status).json({
        error: gate.message,
        code: gate.code,
        required: gate.required,
        available: gate.available,
        guestRemaining: gate.guestRemaining,
        feature: gate.feature,
      });
    }

    try {
      const data = await generateRecommendationExplanation({
        ...parsed.data,
        priority: gate.priorityActive,
      });
      const billing = await gate.commit();
      return res.json({ ...data, _billing: billing });
    } catch (error) {
      console.error('AI recommendation error:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'AI recommendation service is temporarily unavailable.',
      });
    }
  });

  // AI Itinerary Generation (3 credits full) & Single-Day Regeneration (1 credit)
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
    priority: z.boolean().optional(),
  });

  app.post('/api/v1/ai/itinerary', async (req, res) => {
    const parsed = ItineraryRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid itinerary request parameters', details: parsed.error.flatten() });
    }
    if (new Date(parsed.data.endDate) < new Date(parsed.data.startDate)) {
      return res.status(400).json({ error: 'End date must be on or after start date.' });
    }

    const isSingleDay = typeof parsed.data.regenerateDayNumber === 'number';
    const gate = await checkAiCreditAccess(req, {
      cost: isSingleDay ? CREDIT_COSTS.STANDARD_REGENERATE_DAY : CREDIT_COSTS.ADVANCED_FULL_ITINERARY,
      requestPriority: parsed.data.priority,
      featureName: isSingleDay ? 'Regenerate Trip Day' : 'Full AI Itinerary',
    });
    if (!gate.ok) {
      return res.status(gate.status).json({
        error: gate.message,
        code: gate.code,
        required: gate.required,
        available: gate.available,
        guestRemaining: gate.guestRemaining,
        feature: gate.feature,
      });
    }

    try {
      const itinerary = await generateStructuredItinerary({
        ...parsed.data,
        priority: gate.priorityActive,
      });
      const billing = await gate.commit();
      return res.json({ ...itinerary, _billing: billing });
    } catch (error) {
      console.error('AI itinerary error:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Failed to generate itinerary. Please try again.',
      });
    }
  });

  // AI Travel Assistant with Backend Tools (1 credit)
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
    priority: z.boolean().optional(),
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

  const AssistantStreamSchema = AssistantRequestSchema.extend({
    providerMode: z.enum(['ollama', 'cloud', 'auto']).default('ollama'),
    customPersonaNote: z.string().max(600).optional(),
  });

  app.post('/api/v1/ai/assistant', async (req, res) => {
    const parsed = AssistantRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid assistant message payload' });
    }

    const gate = await checkAiCreditAccess(req, {
      cost: CREDIT_COSTS.STANDARD_ASSISTANT,
      requestPriority: parsed.data.priority,
      featureName: 'AI Travel Assistant',
    });
    if (!gate.ok) {
      return res.status(gate.status).json({
        error: gate.message,
        code: gate.code,
        required: gate.required,
        available: gate.available,
        guestRemaining: gate.guestRemaining,
        feature: gate.feature,
      });
    }

    try {
      const result = await runTravelAssistant({
        ...parsed.data,
        priority: gate.priorityActive,
      });
      const billing = await gate.commit();
      return res.json({ ...result, _billing: billing });
    } catch (error) {
      console.error('AI assistant error:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Travel assistant is temporarily unavailable.',
      });
    }
  });

  // Streaming Backend Proxy for Local Ollama (FREE, 0 credits) & Cloud AI (1 credit)
  app.post('/api/v1/ai/assistant/stream', async (req, res) => {
    const parsed = AssistantStreamSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid streaming assistant message payload' });
    }

    const requestedMode = parsed.data.providerMode;
    const hasCustomPersona = Boolean(parsed.data.customPersonaNote && parsed.data.customPersonaNote.trim());
    let effectiveProviderMode: 'ollama' | 'cloud' | 'auto' = requestedMode;

    // Pre-check credit balance BEFORE flushing NDJSON headers so insufficient balance returns clean HTTP 402 JSON
    let gate = await checkAiCreditAccess(req, {
      cost: CREDIT_COSTS.STANDARD_ASSISTANT,
      bypassForLocalOllama: requestedMode === 'ollama',
      requirePro: hasCustomPersona && requestedMode !== 'ollama',
      requestPriority: parsed.data.priority,
      featureName: hasCustomPersona ? 'Saved Custom Prompts & Personas' : 'Cloud AI Assistant',
    });

    // If user chose 'auto' and Cloud credits are exhausted, still let free local Ollama run if healthy
    if (!gate.ok && requestedMode === 'auto' && !hasCustomPersona) {
      const ollamaStatus = await checkServerOllamaStatus();
      if (ollamaStatus.reachable && ollamaStatus.modelAvailable) {
        effectiveProviderMode = 'ollama';
        gate = await checkAiCreditAccess(req, {
          cost: 0,
          bypassForLocalOllama: true,
        });
      }
    }

    if (!gate.ok) {
      return res.status(gate.status).json({
        error: gate.message,
        code: gate.code,
        required: gate.required,
        available: gate.available,
        guestRemaining: gate.guestRemaining,
        feature: gate.feature,
      });
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    let emittedTokens = false;
    let usedCloudProvider = false;
    let streamErrored = false;

    const emit = (event: AssistantStreamEvent) => {
      if (event.type === 'token' && event.text.length > 0) {
        emittedTokens = true;
      } else if (event.type === 'meta') {
        usedCloudProvider = event.provider === 'gemini';
      } else if (event.type === 'error') {
        streamErrored = true;
      }
      if (res.writableEnded || abortController.signal.aborted) return;
      res.write(`${JSON.stringify(event)}\n`);
    };

    try {
      await streamAssistantResponse(
        {
          ...parsed.data,
          providerMode: effectiveProviderMode,
          priority: gate.priorityActive,
          customPersonaNote: gate.isPro || effectiveProviderMode === 'ollama' ? parsed.data.customPersonaNote : undefined,
        },
        emit,
        abortController.signal
      );

      // Deduct credit atomically ONLY AFTER a clean Cloud AI response emitted tokens
      if (emittedTokens && usedCloudProvider && !streamErrored && !abortController.signal.aborted) {
        const billing = await gate.commit();
        emit({
          type: 'credits',
          deducted: billing.deducted,
          creditsRemaining: billing.creditsRemaining,
          freeRemaining: billing.freeRemaining,
          paidRemaining: billing.paidRemaining,
          guestRemaining: billing.guestRemaining,
        });
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        emit({
          type: 'error',
          code: 'STREAM_PARSE_ERROR',
          cloudFallbackAvailable: Boolean(process.env.GEMINI_API_KEY),
          message:
            error instanceof Error ? error.message : 'Streaming assistant encountered an unexpected error.',
        });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Heavy Pro Action: File / Bulk Travel Notes Upload Analysis (5 credits, Pro Only)
  const FileAnalyzeSchema = z.object({
    filename: z
      .string()
      .min(1)
      .max(120)
      .refine((name) => /\.(txt|md|csv|json)$/i.test(name.trim()), {
        message: 'Only .txt, .md, .csv, or .json files are supported.',
      }),
    content: z.string().min(10, 'File must contain at least 10 characters.').max(20000, 'File exceeds 20,000 character limit.'),
    instruction: z.string().max(400).optional(),
    priority: z.boolean().optional(),
  });

  app.post('/api/v1/ai/analyze-file', async (req, res) => {
    const parsed = FileAnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid file upload payload.',
      });
    }

    const gate = await checkAiCreditAccess(req, {
      cost: CREDIT_COSTS.HEAVY_FILE_ANALYSIS,
      requirePro: true,
      requestPriority: parsed.data.priority ?? true,
      featureName: 'File & Bulk Notes Upload',
    });
    if (!gate.ok) {
      return res.status(gate.status).json({
        error: gate.message,
        code: gate.code,
        required: gate.required,
        available: gate.available,
        guestRemaining: gate.guestRemaining,
        feature: gate.feature,
      });
    }

    try {
      const result = await analyzeUploadedTravelNotes({
        filename: parsed.data.filename,
        content: parsed.data.content,
        instruction: parsed.data.instruction,
        priority: gate.priorityActive,
      });
      const billing = await gate.commit();
      return res.json({ ...result, _billing: billing });
    } catch (error) {
      console.error('AI file analysis error:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Unable to analyze uploaded file right now.',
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
