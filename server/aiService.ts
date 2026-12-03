import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import { z } from 'zod';
import {
  SEED_DESTINATIONS,
  SEED_BUSINESSES,
  SEED_REPORTS,
  searchAndRankDestinations,
  calculateTransparentCostEstimate,
  estimateIntercityTravelHours,
  type CurrencyCode,
  type ItineraryDay,
} from '../src/data/nepalData.ts';

const AI_PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen3:4b';
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function getGeminiClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateGeminiContent(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  try {
    return await ai.models.generateContent({
      model: GEMINI_MODEL,
      ...params,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429') || msg.includes('high demand');
    if (isTransient) {
      console.warn(`Primary model ${GEMINI_MODEL} temporarily busy; retrying with ${GEMINI_FALLBACK_MODEL}.`);
      try {
        return await ai.models.generateContent({
          model: GEMINI_FALLBACK_MODEL,
          ...params,
        });
      } catch {
        throw new Error('The AI travel service is experiencing temporary high demand. Please try again in a few seconds.');
      }
    }
    throw err;
  }
}

export function getAiProviderStatus() {
  return {
    activeProvider: AI_PROVIDER === 'ollama' ? 'ollama' : 'gemini',
    model: AI_PROVIDER === 'ollama' ? OLLAMA_MODEL : GEMINI_MODEL,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    ollamaConfigured: AI_PROVIDER === 'ollama',
  };
}

function safeJsonParse<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

// Optional Ollama adapter (for local founder deployment with Qwen3:4b)
async function callOllamaChat(messages: Array<{ role: string; content: string }>, formatJson = false): Promise<string> {
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i.test(OLLAMA_BASE_URL);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), isLocalhost ? 4000 : 25000);
  try {
    const res = await fetch(`${OLLAMA_BASE_URL.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages,
        stream: false,
        ...(formatJson ? { format: 'json' } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Ollama returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return data.message?.content || '';
  } finally {
    clearTimeout(timeout);
  }
}

async function tryOllamaOrFallbackToGemini(
  messages: Array<{ role: string; content: string }>,
  formatJson: boolean
): Promise<string | null> {
  if (AI_PROVIDER !== 'ollama') return null;
  try {
    return await callOllamaChat(messages, formatJson);
  } catch (err) {
    if (process.env.GEMINI_API_KEY) {
      console.warn(
        `Ollama unreachable at ${OLLAMA_BASE_URL}; automatically falling back to Gemini (${GEMINI_MODEL}).`
      );
      return null;
    }
    throw new Error(
      `Local Ollama (${OLLAMA_BASE_URL}) is unreachable and GEMINI_API_KEY is not configured. Start Ollama or configure GEMINI_API_KEY. (${err instanceof Error ? err.message : 'connection failed'})`
    );
  }
}

// Live Open-Meteo weather fetcher (authoritative meteorological API, never invented by AI)
export async function fetchLiveNepalWeather(lat: number, lng: number, locationName: string) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 26.0 || lat > 31.0 || lng < 80.0 || lng > 89.0) {
    throw new Error('Coordinates must be within Nepal bounds (26–31°N, 80–89°E).');
  }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,weather_code,wind_speed_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum&timezone=Asia%2FKathmandu&forecast_days=7`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Open-Meteo weather provider returned status ${response.status}`);
    }
    const raw = (await response.json()) as {
      current?: {
        temperature_2m: number;
        wind_speed_10m: number;
        weather_code: number;
        is_day: number;
      };
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_probability_max: number[];
        snowfall_sum: number[];
      };
    };

    const codeLabel = (code: number): string => {
      if (code === 0) return 'Clear sky';
      if (code <= 3) return 'Partly cloudy';
      if (code <= 48) return 'Fog or mist';
      if (code <= 57) return 'Light drizzle';
      if (code <= 67) return 'Rain showers';
      if (code <= 77) return 'Snowfall';
      if (code <= 82) return 'Heavy rain showers';
      if (code <= 86) return 'Snow showers';
      return 'Thunderstorm risk';
    };

    const current = raw.current || { temperature_2m: 0, wind_speed_10m: 0, weather_code: 0, is_day: 1 };
    const daily = (raw.daily?.time || []).map((date, idx) => ({
      date,
      tempMaxC: Math.round(raw.daily?.temperature_2m_max?.[idx] ?? 0),
      tempMinC: Math.round(raw.daily?.temperature_2m_min?.[idx] ?? 0),
      precipProbMax: Math.round(raw.daily?.precipitation_probability_max?.[idx] ?? 0),
      snowfallCm: Number((raw.daily?.snowfall_sum?.[idx] ?? 0).toFixed(1)),
      weatherCode: raw.daily?.weather_code?.[idx] ?? 0,
      conditionLabel: codeLabel(raw.daily?.weather_code?.[idx] ?? 0),
    }));

    const alerts: string[] = [];
    if (daily.some((d) => d.snowfallCm > 0.5)) {
      alerts.push('Snowfall forecast within 7 days — pack insulated winter layers and verify trail/pass safety.');
    }
    if (daily.some((d) => d.precipProbMax >= 70)) {
      alerts.push('High rain probability (>70%) on upcoming days — watch for slippery trails and highway landslide delays.');
    }
    if (current.wind_speed_10m >= 30) {
      alerts.push('Strong winds currently measured — check domestic mountain flight schedules.');
    }

    const suitabilityNote =
      alerts.length === 0
        ? 'Forecast shows generally favorable outdoor visibility and travel conditions for the coming week.'
        : 'Mixed weather windows ahead; prioritize early-morning viewpoints and monitor local advisories.';

    return {
      locationName,
      lat,
      lng,
      fetchedAt: new Date().toISOString(),
      provider: 'Open-Meteo Meteorological Forecast API' as const,
      current: {
        temperatureC: Math.round(current.temperature_2m),
        windSpeedKmh: Math.round(current.wind_speed_10m),
        weatherCode: current.weather_code,
        conditionLabel: codeLabel(current.weather_code),
        isDay: current.is_day === 1,
      },
      daily,
      alerts,
      suitabilityNote,
    };
  } finally {
    clearTimeout(timeout);
  }
}

// 1. Personalized Recommendation Explanation (DB Filtering FIRST, AI explains WHY)
export async function generateRecommendationExplanation(input: {
  queryText: string;
  budgetTier?: string;
  days?: number;
  interests?: string[];
  season?: string;
}) {
  const ranked = searchAndRankDestinations(SEED_DESTINATIONS, {
    query: input.queryText,
    budgetTier: input.budgetTier && input.budgetTier !== 'all' ? input.budgetTier : undefined,
    maxDays: input.days && input.days > 0 ? input.days : undefined,
    interests: input.interests && input.interests.length > 0 ? input.interests : undefined,
    season: input.season && input.season !== 'all' ? input.season : undefined,
  });

  // Fallback to relaxed filter if strict query returned 0 so user still gets honest alternatives
  const topCandidates =
    ranked.length > 0
      ? ranked.slice(0, 4)
      : searchAndRankDestinations(SEED_DESTINATIONS, {
          userInterests: input.interests,
          sortBy: 'relevance',
        }).slice(0, 3);

  const strictMatched = ranked.length > 0;
  const candidateBrief = topCandidates.map((d) => ({
    slug: d.slug,
    name: d.name,
    region: d.region,
    climate: d.climate,
    budgetTier: d.budgetTier,
    recommendedDays: d.recommendedDays,
    minDailyNpr: d.minDailyNpr,
    maxDailyNpr: d.maxDailyNpr,
    bestMonths: d.bestMonths,
    matchReasons: d.matchReasons,
    travelRequirements: d.travelRequirements,
  }));

  const prompt = `You are a trustworthy Nepal travel advisor.
User request: "${input.queryText || 'Recommend places based on my preferences'}"
Constraints: days=${input.days ?? 'flexible'}, budget=${input.budgetTier || 'any'}, season=${input.season || 'any'}, interests=${(input.interests || []).join(', ') || 'general'}.
Exact database filter matched: ${strictMatched ? 'yes' : 'no exact match—showing closest alternatives'}.

Verified destinations from our database:
${JSON.stringify(candidateBrief, null, 2)}

Provide a clear, grounded JSON response with:
- summary: 2 concise sentences addressing the user's request directly and honestly noting if any constraint was relaxed or if live road/flight details must be verified.
- explanations: array of { slug, whyItFits (2 concrete sentences tied to the user's constraints), practicalTip (1 short sentence), uncertaintyNote (1 honest note about seasonal/cost/permit variability) } for each destination above.
Do NOT invent destinations not in the list and do NOT fabricate live road conditions or exact hotel prices.`;

  let parsed: {
    summary: string;
    explanations: Array<{ slug: string; whyItFits: string; practicalTip: string; uncertaintyNote: string }>;
  };

  const ollamaRaw = await tryOllamaOrFallbackToGemini([{ role: 'user', content: prompt }], true);
  if (ollamaRaw !== null) {
    parsed = safeJsonParse(ollamaRaw);
  } else {
    const ai = getGeminiClient();
    const response = await generateGeminiContent(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            explanations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  slug: { type: Type.STRING },
                  whyItFits: { type: Type.STRING },
                  practicalTip: { type: Type.STRING },
                  uncertaintyNote: { type: Type.STRING },
                },
                required: ['slug', 'whyItFits', 'practicalTip', 'uncertaintyNote'],
              },
            },
          },
          required: ['summary', 'explanations'],
        },
      },
    });
    parsed = safeJsonParse(response.text || '{}');
  }

  return {
    strictMatched,
    summary: parsed.summary || 'Here are the strongest verified Nepal matches based on your criteria.',
    recommendations: topCandidates.map((dest) => {
      const exp = parsed.explanations?.find((e) => e.slug === dest.slug);
      return {
        destination: dest,
        whyItFits: exp?.whyItFits || dest.matchReasons.join('. '),
        practicalTip: exp?.practicalTip || dest.howToReach,
        uncertaintyNote: exp?.uncertaintyNote || 'Verify current seasonal weather and permit tariffs before departure.',
      };
    }),
  };
}

// Zod schema validating AI-generated itineraries
const ItineraryActivitySchema = z.object({
  timeOfDay: z.enum(['Morning', 'Afternoon', 'Evening']),
  title: z.string().min(2).max(120),
  location: z.string().min(2).max(100),
  durationHours: z.number().min(0.5).max(8),
  estimatedCostNpr: z.number().int().min(0).max(500000),
  notes: z.string().max(300),
});

const ItineraryDaySchema = z.object({
  dayNumber: z.number().int().min(1).max(30),
  date: z.string().min(8).max(20),
  title: z.string().min(2).max(120),
  destinationSlug: z.string().min(2).max(100),
  accommodationArea: z.string().min(2).max(120),
  transportSuggestion: z.string().min(2).max(180),
  estimatedTravelTime: z.string().min(2).max(80),
  estimatedDayCostNpr: z.number().int().min(0).max(1000000),
  practicalNotes: z.string().max(400),
  uncertaintyNote: z.string().max(300),
  activities: z.array(ItineraryActivitySchema).min(2).max(5),
});

const GeneratedItinerarySchema = z.object({
  summary: z.string().max(500),
  uncertaintyWarnings: z.array(z.string()).max(6),
  days: z.array(ItineraryDaySchema).min(1).max(14),
});

// 2. AI Itinerary Generation & Single-Day Regeneration
export async function generateStructuredItinerary(input: {
  title: string;
  startLocation: string;
  destinationSlugs: string[];
  startDate: string;
  endDate: string;
  travelers: number;
  budgetTier: string;
  interests: string[];
  travelStyle: string;
  transportPref: string;
  accommodationPref: string;
  specialRequirements?: string;
  regenerateDayNumber?: number;
  existingDays?: ItineraryDay[];
}) {
  const start = new Date(input.startDate);
  const end = new Date(input.endDate);
  const diffDays = Math.max(1, Math.min(14, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1));

  const validDates: string[] = [];
  for (let i = 0; i < diffDays; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    validDates.push(d.toISOString().slice(0, 10));
  }

  const destDetails = SEED_DESTINATIONS.filter((d) =>
    input.destinationSlugs.length > 0 ? input.destinationSlugs.includes(d.slug) : true
  ).map((d) => ({
    slug: d.slug,
    name: d.name,
    region: d.region,
    recommendedDays: d.recommendedDays,
    minDailyNpr: d.minDailyNpr,
    maxDailyNpr: d.maxDailyNpr,
    thingsToDo: d.thingsToDo,
    howToReach: d.howToReach,
  }));

  const isSingleDay = typeof input.regenerateDayNumber === 'number' && input.regenerateDayNumber >= 1 && input.regenerateDayNumber <= diffDays;

  const prompt = isSingleDay
    ? `Regenerate ONLY Day ${input.regenerateDayNumber} (${validDates[input.regenerateDayNumber! - 1]}) for this Nepal trip: "${input.title}".
Travelers: ${input.travelers}, Budget: ${input.budgetTier}, Style: ${input.travelStyle}, Transport: ${input.transportPref}, Accommodation: ${input.accommodationPref}.
Interests: ${input.interests.join(', ') || 'General Nepal highlights'}.
Special requirements: ${input.specialRequirements || 'None'}.
Current trip context: ${JSON.stringify((input.existingDays || []).map((d) => ({ dayNumber: d.dayNumber, title: d.title, destinationSlug: d.destinationSlug })))}
Verified Nepal destinations allowed: ${JSON.stringify(destDetails)}
Produce a fresh alternative for Day ${input.regenerateDayNumber} that stays geographically logical with adjacent days, avoids overloading the schedule (exactly 3 activities: Morning, Afternoon, Evening), uses non-negative NPR cost estimates, and includes honest uncertainty notes (never fabricate live prices or road openings). Return JSON with { summary, uncertaintyWarnings, days: [singleDayObject] }.`
    : `Design a realistic, geographically coherent ${diffDays}-day Nepal itinerary titled "${input.title}".
Start location: ${input.startLocation}
Exact dates to cover (MUST match these exact YYYY-MM-DD dates in order): ${validDates.join(', ')}
Travelers: ${input.travelers}, Budget tier: ${input.budgetTier}, Travel style: ${input.travelStyle}
Transport preference: ${input.transportPref}, Accommodation: ${input.accommodationPref}
Interests: ${input.interests.join(', ') || 'Mountains, Culture, Nature'}
Special requirements: ${input.specialRequirements || 'None'}

Verified Nepal destinations you must anchor to (use exact destinationSlug values):
${JSON.stringify(destDetails)}

Rules:
- Exactly ${diffDays} days, dayNumber 1..${diffDays}, using the exact dates listed above.
- Each day has 3 balanced activities (Morning, Afternoon, Evening) — never overloaded.
- Account for realistic Nepal mountain travel times between cities.
- All estimatedCostNpr and estimatedDayCostNpr values must be realistic non-negative integers in NPR for ${input.travelers} traveler(s).
- Include honest uncertaintyNote per day reminding travelers that live road/flight schedules and supplier rates must be verified locally.
- Return valid JSON matching the schema.`;

  let rawJson: unknown;
  const ollamaItineraryRaw = await tryOllamaOrFallbackToGemini([{ role: 'user', content: prompt }], true);
  if (ollamaItineraryRaw !== null) {
    rawJson = safeJsonParse(ollamaItineraryRaw);
  } else {
    const ai = getGeminiClient();
    const response = await generateGeminiContent(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            uncertaintyWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
            days: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayNumber: { type: Type.INTEGER },
                  date: { type: Type.STRING },
                  title: { type: Type.STRING },
                  destinationSlug: { type: Type.STRING },
                  accommodationArea: { type: Type.STRING },
                  transportSuggestion: { type: Type.STRING },
                  estimatedTravelTime: { type: Type.STRING },
                  estimatedDayCostNpr: { type: Type.INTEGER },
                  practicalNotes: { type: Type.STRING },
                  uncertaintyNote: { type: Type.STRING },
                  activities: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        timeOfDay: { type: Type.STRING },
                        title: { type: Type.STRING },
                        location: { type: Type.STRING },
                        durationHours: { type: Type.NUMBER },
                        estimatedCostNpr: { type: Type.INTEGER },
                        notes: { type: Type.STRING },
                      },
                      required: ['timeOfDay', 'title', 'location', 'durationHours', 'estimatedCostNpr', 'notes'],
                    },
                  },
                },
                required: [
                  'dayNumber',
                  'date',
                  'title',
                  'destinationSlug',
                  'accommodationArea',
                  'transportSuggestion',
                  'estimatedTravelTime',
                  'estimatedDayCostNpr',
                  'practicalNotes',
                  'uncertaintyNote',
                  'activities',
                ],
              },
            },
          },
          required: ['summary', 'uncertaintyWarnings', 'days'],
        },
      },
    });
    rawJson = safeJsonParse(response.text || '{}');
  }

  // Normalize timeOfDay & validate strictly with Zod
  const obj = rawJson as { summary?: string; uncertaintyWarnings?: string[]; days?: Array<Record<string, unknown>> };
  if (Array.isArray(obj.days)) {
    obj.days = obj.days.map((day, idx) => {
      const normalizedDate = isSingleDay
        ? validDates[input.regenerateDayNumber! - 1]
        : validDates[idx] || validDates[validDates.length - 1];
      const activities = Array.isArray(day.activities)
        ? (day.activities as Array<Record<string, unknown>>).slice(0, 4).map((a, aIdx) => ({
            timeOfDay: (['Morning', 'Afternoon', 'Evening'].includes(String(a.timeOfDay))
              ? String(a.timeOfDay)
              : ['Morning', 'Afternoon', 'Evening'][aIdx % 3]) as 'Morning' | 'Afternoon' | 'Evening',
            title: String(a.title || 'Explore local highlights').slice(0, 120),
            location: String(a.location || input.startLocation).slice(0, 100),
            durationHours: Math.max(0.5, Math.min(8, Number(a.durationHours) || 2)),
            estimatedCostNpr: Math.max(0, Math.round(Number(a.estimatedCostNpr) || 0)),
            notes: String(a.notes || '').slice(0, 300),
          }))
        : [];
      return {
        dayNumber: isSingleDay ? input.regenerateDayNumber! : idx + 1,
        date: normalizedDate,
        title: String(day.title || `Day ${idx + 1} in Nepal`).slice(0, 120),
        destinationSlug: SEED_DESTINATIONS.some((d) => d.slug === day.destinationSlug)
          ? String(day.destinationSlug)
          : input.destinationSlugs[0] || 'pokhara-phewa-lake',
        accommodationArea: String(day.accommodationArea || 'Central town guesthouse area').slice(0, 120),
        transportSuggestion: String(day.transportSuggestion || input.transportPref || 'Local vehicle').slice(0, 180),
        estimatedTravelTime: String(day.estimatedTravelTime || '1–2 hours').slice(0, 80),
        estimatedDayCostNpr: Math.max(0, Math.round(Number(day.estimatedDayCostNpr) || 5000)),
        practicalNotes: String(day.practicalNotes || '').slice(0, 400),
        uncertaintyNote: String(day.uncertaintyNote || 'Estimated costs and transit times depend on season and local conditions.').slice(0, 300),
        activities,
      };
    });
  }

  return GeneratedItinerarySchema.parse(obj);
}

// 3. Context-Aware AI Travel Assistant with Backend Tools
const assistantToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'search_destinations',
    description: 'Search Nepal destinations by keyword, budget tier (budget, mid-range, luxury), season (spring, monsoon, autumn, winter), or max trip days.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Keyword like mountain, snow, lake, wildlife, peaceful, culture' },
        budgetTier: { type: Type.STRING, description: 'budget, mid-range, or luxury' },
        season: { type: Type.STRING, description: 'spring, monsoon, autumn, or winter' },
        maxDays: { type: Type.INTEGER, description: 'Maximum recommended days' },
      },
    },
  },
  {
    name: 'get_destination_details',
    description: 'Get authoritative details, best months, permits, safety notes, and access info for a specific Nepal destination slug.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        slug: { type: Type.STRING, description: 'Destination slug e.g. pokhara-phewa-lake, mustang-valley, everest-khumbu-namche' },
      },
      required: ['slug'],
    },
  },
  {
    name: 'search_businesses',
    description: 'Find verified hotels, guesthouses, restaurants, trekking agencies, guides, or transport providers in Nepal.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destinationSlug: { type: Type.STRING, description: 'Optional destination slug filter' },
        category: { type: Type.STRING, description: 'Optional category e.g. Hotel, Restaurant, Trekking Agency, Transport Provider' },
      },
    },
  },
  {
    name: 'calculate_budget',
    description: 'Calculate transparent Budget, Mid-range, and Premium trip cost estimates in NPR or international currencies.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destinationSlugs: { type: Type.ARRAY, items: { type: Type.STRING } },
        days: { type: Type.INTEGER },
        travelers: { type: Type.INTEGER },
        currency: { type: Type.STRING, description: 'USD, NPR, EUR, GBP, AUD, or INR' },
        includeGuide: { type: Type.BOOLEAN },
      },
      required: ['days', 'travelers'],
    },
  },
  {
    name: 'calculate_travel_duration',
    description: 'Estimate overland or flight travel time between two Nepal locations.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fromLocation: { type: Type.STRING },
        toDestinationSlug: { type: Type.STRING },
      },
      required: ['fromLocation', 'toDestinationSlug'],
    },
  },
  {
    name: 'get_weather',
    description: 'Fetch real live 7-day meteorological forecast from Open-Meteo for a Nepal destination slug.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destinationSlug: { type: Type.STRING },
      },
      required: ['destinationSlug'],
    },
  },
  {
    name: 'get_road_reports',
    description: 'Fetch verified road and trail condition reports for a Nepal destination or across Nepal.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        destinationSlug: { type: Type.STRING },
      },
    },
  },
  {
    name: 'propose_itinerary_update',
    description: 'Propose an itinerary change for the user active trip. Does NOT overwrite the trip directly; returns a structured proposal requiring explicit user approval.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        dayNumber: { type: Type.INTEGER, description: 'Day number to modify' },
        summary: { type: Type.STRING, description: 'Brief explanation of the proposed change' },
        newTitle: { type: Type.STRING },
        newActivities: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              timeOfDay: { type: Type.STRING },
              title: { type: Type.STRING },
              location: { type: Type.STRING },
              durationHours: { type: Type.NUMBER },
              estimatedCostNpr: { type: Type.INTEGER },
              notes: { type: Type.STRING },
            },
          },
        },
      },
      required: ['dayNumber', 'summary', 'newTitle'],
    },
  },
];

export interface AssistantProposal {
  dayNumber: number;
  summary: string;
  newTitle: string;
  newActivities?: Array<{
    timeOfDay: 'Morning' | 'Afternoon' | 'Evening';
    title: string;
    location: string;
    durationHours: number;
    estimatedCostNpr: number;
    notes: string;
  }>;
}

export async function runTravelAssistant(input: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userContext?: {
    interests?: string[];
    budgetTier?: string;
    travelersCount?: number;
    activeTrip?: {
      id: string;
      title: string;
      startDate: string;
      endDate: string;
      days: ItineraryDay[];
    } | null;
    selectedDestinationSlug?: string | null;
  };
}) {
  const toolsExecuted: string[] = [];
  let proposedUpdate: AssistantProposal | null = null;

  async function executeTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    toolsExecuted.push(name);
    switch (name) {
      case 'search_destinations': {
        const hits = searchAndRankDestinations(SEED_DESTINATIONS, {
          query: typeof args.query === 'string' ? args.query : undefined,
          budgetTier: typeof args.budgetTier === 'string' ? args.budgetTier : undefined,
          season: typeof args.season === 'string' ? args.season : undefined,
          maxDays: typeof args.maxDays === 'number' ? args.maxDays : undefined,
        }).slice(0, 5);
        return hits.map((d) => ({
          slug: d.slug,
          name: d.name,
          region: d.region,
          climate: d.climate,
          budgetTier: d.budgetTier,
          recommendedDays: d.recommendedDays,
          bestMonths: d.bestMonths,
          minDailyNpr: d.minDailyNpr,
          matchReasons: d.matchReasons,
        }));
      }
      case 'get_destination_details': {
        const slug = String(args.slug || '');
        const dest = SEED_DESTINATIONS.find((d) => d.slug === slug || d.name.toLowerCase().includes(slug.toLowerCase()));
        if (!dest) return { error: 'Destination not found in verified catalogue.' };
        return dest;
      }
      case 'search_businesses': {
        const slug = typeof args.destinationSlug === 'string' ? args.destinationSlug : '';
        const cat = typeof args.category === 'string' ? args.category.toLowerCase() : '';
        return SEED_BUSINESSES.filter((b) => {
          if (slug && b.destinationSlug !== slug) return false;
          if (cat && !b.category.toLowerCase().includes(cat)) return false;
          return true;
        }).map((b) => ({
          name: b.name,
          category: b.category,
          destinationSlug: b.destinationSlug,
          priceRange: b.priceRange,
          minPriceNpr: b.minPriceNpr,
          maxPriceNpr: b.maxPriceNpr,
          isVerified: b.isVerified,
          bookingInstructions: b.bookingInstructions,
        }));
      }
      case 'calculate_budget': {
        return calculateTransparentCostEstimate({
          destinationSlugs: Array.isArray(args.destinationSlugs) ? args.destinationSlugs.map(String) : ['pokhara-phewa-lake'],
          days: Number(args.days) || 5,
          travelers: Number(args.travelers) || 1,
          currency: (String(args.currency || 'USD').toUpperCase() as CurrencyCode) || 'USD',
          includeGuide: Boolean(args.includeGuide),
        });
      }
      case 'calculate_travel_duration': {
        return estimateIntercityTravelHours(String(args.fromLocation || 'Kathmandu'), String(args.toDestinationSlug || 'pokhara-phewa-lake'), SEED_DESTINATIONS);
      }
      case 'get_weather': {
        const dest = SEED_DESTINATIONS.find((d) => d.slug === String(args.destinationSlug || ''));
        if (!dest) return { error: 'Unknown destination slug for weather lookup.' };
        try {
          return await fetchLiveNepalWeather(dest.lat, dest.lng, dest.name);
        } catch (err) {
          return { error: `Weather provider temporarily unavailable: ${err instanceof Error ? err.message : 'unknown error'}` };
        }
      }
      case 'get_road_reports': {
        const slug = typeof args.destinationSlug === 'string' ? args.destinationSlug : '';
        const matched = slug ? SEED_REPORTS.filter((r) => r.targetSlug === slug) : SEED_REPORTS;
        return matched.length > 0
          ? matched
          : { note: 'No active verified road closures logged in our database for this destination. Always double-check locally before departure.' };
      }
      case 'propose_itinerary_update': {
        const dayNum = Math.max(1, Math.min(30, Number(args.dayNumber) || 1));
        const rawActs = Array.isArray(args.newActivities) ? (args.newActivities as Array<Record<string, unknown>>) : undefined;
        proposedUpdate = {
          dayNumber: dayNum,
          summary: String(args.summary || 'Proposed itinerary adjustment'),
          newTitle: String(args.newTitle || `Updated Day ${dayNum}`),
          newActivities: rawActs?.slice(0, 4).map((a, idx) => ({
            timeOfDay: (['Morning', 'Afternoon', 'Evening'].includes(String(a.timeOfDay))
              ? String(a.timeOfDay)
              : ['Morning', 'Afternoon', 'Evening'][idx % 3]) as 'Morning' | 'Afternoon' | 'Evening',
            title: String(a.title || 'Activity'),
            location: String(a.location || 'Nepal'),
            durationHours: Math.max(0.5, Math.min(8, Number(a.durationHours) || 2)),
            estimatedCostNpr: Math.max(0, Math.round(Number(a.estimatedCostNpr) || 0)),
            notes: String(a.notes || ''),
          })),
        };
        return {
          status: 'proposal_staged_for_user_approval',
          message: 'Proposal created. Inform the user to click Approve & Apply in the interface before the trip is modified.',
          proposal: proposedUpdate,
        };
      }
      default:
        return { error: 'Unknown tool' };
    }
  }

  const systemInstruction = `You are the Nepal AI Travel Companion assistant.
Rules:
1. Ground answers in the backend tools (search_destinations, get_destination_details, search_businesses, calculate_budget, calculate_travel_duration, get_weather, get_road_reports, propose_itinerary_update) rather than guessing.
2. NEVER invent live road openings, real-time hotel availability, or unverified weather forecasts. If live data is unavailable, state that honestly.
3. Clearly separate verified facts (e.g., official permit tariffs, Open-Meteo forecast) from planning estimates.
4. When the user asks to change their active trip itinerary, call propose_itinerary_update and explain that they must approve the change before saving.
5. Keep responses warm, well-structured, concise, and practical for international and domestic travelers exploring Nepal.

Current User Context:
- Interests: ${(input.userContext?.interests || []).join(', ') || 'Not yet set'}
- Preferred budget tier: ${input.userContext?.budgetTier || 'Flexible'}
- Travelers: ${input.userContext?.travelersCount || 1}
- Selected destination: ${input.userContext?.selectedDestinationSlug || 'None'}
- Active trip: ${input.userContext?.activeTrip ? `${input.userContext.activeTrip.title} (${input.userContext.activeTrip.startDate} to ${input.userContext.activeTrip.endDate}, ${input.userContext.activeTrip.days.length} days)` : 'No active trip selected'}`;

  if (AI_PROVIDER === 'ollama') {
    const msgs = [
      { role: 'system', content: systemInstruction },
      ...input.history.slice(-8).map((h) => ({ role: h.role, content: h.content })),
      { role: 'user', content: input.message },
    ];
    const reply = await tryOllamaOrFallbackToGemini(msgs, false);
    if (reply !== null) {
      return { reply, toolsExecuted, proposedUpdate };
    }
  }

  const ai = getGeminiClient();
  const contents: Array<Record<string, unknown>> = [
    ...input.history.slice(-8).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    })),
    { role: 'user', parts: [{ text: input.message }] },
  ];

  // Up to 3 tool-calling rounds
  for (let round = 0; round < 3; round++) {
    const response = await generateGeminiContent(ai, {
      contents: contents as never,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: assistantToolDeclarations }],
      },
    });

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      return {
        reply: response.text || 'I could not generate a response right now. Please try rephrasing your Nepal travel question.',
        toolsExecuted: Array.from(new Set(toolsExecuted)),
        proposedUpdate,
      };
    }

    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) {
      contents.push(modelContent as unknown as Record<string, unknown>);
    }

    const responseParts = [];
    for (const call of calls) {
      const result = await executeTool(call.name || '', (call.args as Record<string, unknown>) || {});
      responseParts.push({
        functionResponse: {
          id: call.id,
          name: call.name,
          response: { result },
        },
      });
    }
    contents.push({ role: 'user', parts: responseParts });
  }

  // Final synthesis turn if tool rounds exhausted
  const finalResp = await generateGeminiContent(ai, {
    contents: contents as never,
    config: { systemInstruction },
  });

  return {
    reply: finalResp.text || 'Here is what I gathered from our Nepal travel records.',
    toolsExecuted: Array.from(new Set(toolsExecuted)),
    proposedUpdate,
  };
}
