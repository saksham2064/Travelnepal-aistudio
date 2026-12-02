# REST API Reference (`/api/v1/*`)

All API endpoints are served by Express (`server.ts`) under `/api/v1/` with JSON payloads, Zod validation, and rate limiting:
- **General API limit**: `120 requests / minute / IP`
- **AI endpoints limit (`/api/v1/ai/*`)**: `20 requests / minute / IP`

---

## 1. Health & AI Provider Status
`GET /api/v1/health`

Returns server readiness and active AI provider metadata (never exposes API keys).

**Response `200 OK`**
```json
{
  "status": "ok",
  "service": "Nepal AI Travel Companion API",
  "version": "v1",
  "ai": {
    "provider": "gemini",
    "configured": true,
    "model": "gemini-4-hydrogen"
  },
  "timestamp": "2026-10-18T10:00:00.000Z"
}
```

---

## 2. Destination Discovery & One-Word Search
`GET /api/v1/destinations`

Supports one-word semantic synonym search (`Mountain`, `Snow`, `Cold`, `Lake`, `Nature`, `Waterfall`, `Trekking`, `Peaceful`, `Adventure`, `Culture`, `Cheap`, `Family`) plus structured filters.

**Query Parameters**
| Parameter | Type | Description |
|---|---|---|
| `q` | string | Free-text or one-word search query (max 120 chars) |
| `region` | string | Region filter or `all` |
| `category` | string | Category filter or `all` |
| `budget` | string | `budget` \| `mid-range` \| `luxury` \| `all` |
| `climate` | string | Climate filter or `all` |
| `season` | string | `spring` \| `monsoon` \| `autumn` \| `winter` \| `all` |
| `interests` | string | Comma-separated interest IDs |
| `maxDays` | number | Maximum recommended duration in days |
| `sort` | string | `relevance` \| `rating` \| `popularity` \| `cost_asc` \| `cost_desc` |
| `page` | number | Page index (default `1`) |
| `pageSize` | number | Page size `1..24` (default `12`) |

**Response `200 OK`**
```json
{
  "total": 4,
  "page": 1,
  "pageSize": 12,
  "items": [
    {
      "slug": "everest-khumbu-namche",
      "name": "Everest Khumbu & Namche Bazaar",
      "matchScore": 62,
      "matchReasons": ["Matches related qualities (snow, alpine, glaciers)"]
    }
  ]
}
```

---

## 3. Destination Detail Bundle
`GET /api/v1/destinations/:slug`

Returns the destination dossier along with nearby destinations, linked local businesses, and active condition reports. Returns `404` if slug is unknown.

---

## 4. Live Nepal Weather (Open-Meteo)
`GET /api/v1/weather?lat=27.7172&lng=85.3240&name=Kathmandu`

Fetches live meteorological conditions and a 5-day forecast from Open-Meteo. Coordinates are strictly validated within Nepal bounds (`lat 26–31`, `lng 80–89`). Returns `400` on out-of-bounds coordinates or `502` if Open-Meteo is unreachable.

---

## 5. Transparent Cost & Travel Time Estimator
`POST /api/v1/estimates/cost-time`

Calculates Budget, Mid-range, and Premium cost breakdowns, intercity travel-time estimates, explicit assumptions, and currency conversion.

**Request Body**
```json
{
  "destinationSlugs": ["pokhara-phewa-sarangkot", "annapurna-base-camp-ghorepani"],
  "days": 7,
  "travelers": 2,
  "currency": "USD",
  "includeGuide": true,
  "startLocation": "kathmandu-bhaktapur-valley"
}
```

**Response `200 OK`**
Returns `tiers` (`Budget`, `Mid-range`, `Premium` with itemized NPR + selected currency totals), `estimatedIntercityHours`, `assumptions`, `source`, `lastUpdated`, `confidenceLabel`, and `disclaimer`.

---

## 6. Grounded AI Recommendations Explanation
`POST /api/v1/ai/recommendations`

Runs deterministic database ranking first, then uses the configured server-side AI provider to explain why top destinations match the traveler's query and highlight seasonal/logistical caveats.

**Request Body**
```json
{
  "queryText": "Peaceful snow mountains for 6 days",
  "budgetTier": "mid-range",
  "days": 6,
  "interests": ["mountains", "peaceful"],
  "season": "autumn"
}
```

---

## 7. AI Itinerary Generation & Single-Day Regeneration
`POST /api/v1/ai/itinerary`

Generates a Zod-validated day-by-day itinerary (or regenerates a single day when `regenerateDayNumber` and `existingDays` are supplied). Validates `endDate >= startDate` and returns a structured draft for user review before saving.

---

## 8. Context-Aware AI Travel Assistant
`POST /api/v1/ai/assistant`

Executes multi-turn Nepal travel guidance backed by 8 server-side tools:
- `search_destinations`
- `get_destination_details`
- `search_businesses`
- `calculate_budget`
- `calculate_travel_duration`
- `get_weather`
- `get_road_reports`
- `propose_itinerary_update` (returns a staged proposal; never mutates the user's saved trip without explicit UI approval)
