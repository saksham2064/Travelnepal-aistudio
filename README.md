# Nepal AI Travel Companion

An intelligent, full-stack travel discovery, trip planning, and local directory platform designed specifically for international and domestic tourists traveling across Nepal.

## Core Features

1. **Visual Interest Onboarding & Personalization**
   - 20 selectable Nepal interest profiles (Himalayas, Snow & Glaciers, Trekking, Lakes, Wildlife, Heritage, Budget, Luxury, Family, Spiritual, etc.) plus optional logistics.
   - Instant skip option; saved preferences persist to Firestore and rank recommendations across discovery and AI tools.
2. **Destination Discovery & One-Word Search**
   - Supports instant one-word searches (`Mountain`, `Cold`, `Snow`, `Lake`, `Nature`, `Waterfall`, `Trekking`, `Peaceful`, `Adventure`, `Culture`, `Cheap`, `Family`) using synonym expansion, combined with region, category, budget, climate, season, and duration filters.
   - Interactive Leaflet + OpenStreetMap Map/List toggle and rich destination dossiers (seasonal guidance, road/transport notes, permits, safety notes, FAQs, nearby destinations).
3. **Grounded AI Recommendations, Itinerary Studio & Tool-Using Assistant**
   - Database filtering and ranking run first; the server-side AI service (`server/aiService.ts`) explains why each destination matches and notes uncertainties.
   - Multi-trip planner with AI full-trip and single-day regeneration validated with Zod, manual activity add/remove, day reordering, interactive route map, and print/PDF export.
   - Context-aware AI Travel Assistant backed by 8 server-side tools (`search_destinations`, `get_destination_details`, `search_businesses`, `calculate_budget`, `calculate_travel_duration`, `get_weather`, `get_road_reports`, `propose_itinerary_update`). Itinerary updates always require explicit user approval before modifying saved trips.
4. **Transparent Cost & Travel Duration Estimator**
   - Three tiers (Budget, Mid-range, Premium) across NPR, USD, EUR, GBP, AUD, and INR with explicit assumptions, permit fees, intercity travel-time estimates, source citations, and disclaimers.
5. **Live Weather vs. Seasonal Guidance**
   - Real-time meteorological forecasts fetched via Open-Meteo (with Nepal coordinate validation), strictly separated from curated seasonal climate guidance so AI never fabricates live weather.
6. **Local Business Directory & Partner Dashboard**
   - Hotels, resorts, trekking agencies, guides, restaurants, and transport providers.
   - Clear verified vs. unverified status badges; direct phone, WhatsApp, external booking links, and booking instructions (no fake reservation processing).
   - Business owners manage listings and reply to customer reviews.
7. **Community Reviews, Road/Safety Reports & Admin Console**
   - Users submit reviews and condition reports (road blockages, closures, price changes, safety warnings) with expiry dates and confidence labels.
   - Administrators approve/reject business listings, verify or resolve reports, moderate reviews, manage featured destinations, and review audit logs.
8. **PWA & Offline Trail Vault**
   - Installable Progressive Web App (`vite-plugin-pwa` + Workbox service worker).
   - IndexedDB offline storage for saved destinations, itineraries, and queued condition reports that auto-sync when connectivity returns.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Leaflet + OpenStreetMap, `vite-plugin-pwa`, IndexedDB.
- **Backend**: Node.js + Express (`server.ts`) under `/api/v1/*`, Zod validation, `express-rate-limit`.
- **Database & Authentication**: Firebase Firestore (persistent database with RBAC & ownership-enforced `firestore.rules`) + Firebase Authentication (Google Sign-In).
- **AI Service Layer**: Pluggable server-side adapter (`server/aiService.ts`) running live with Gemini (`@google/genai`) by default, with built-in support for local Ollama (`qwen3:4b` at `http://localhost:11434`) via `AI_PROVIDER=ollama`.

---

## Getting Started (Local Development)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your credentials:
   ```bash
   cp .env.example .env
   ```
   - To run with **Gemini** (default): set `AI_PROVIDER=gemini` and provide `GEMINI_API_KEY`.
   - To run with **local Ollama (`qwen3:4b`)**: install Ollama, run `ollama pull qwen3:4b`, and set `AI_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434`, and `OLLAMA_MODEL=qwen3:4b`.

3. **Run the development server**
   ```bash
   npm run dev
   ```
   The full-stack app (Express API + Vite frontend) starts on `http://localhost:3000`.

4. **Run automated tests & checks**
   ```bash
   npx tsx tests/run-tests.ts
   npm run lint
   npm run build
   npx eslint firestore.rules
   ```

---

## Architecture & Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Entity-Relationship Diagram & Data Model](docs/ERD.md)
- [REST API Reference (`/api/v1/*`)](docs/API.md)
- [Firestore Security Specification](security_spec.md)

---

## What the Founder Must Set Up Manually

### 1. Required for Local Development
- Ensure Node.js 20+ is installed and run `npm install`.
- Create `.env` from `.env.example` with a valid `GEMINI_API_KEY` (or install Ollama locally and run `ollama pull qwen3:4b` with `AI_PROVIDER=ollama`).
- Confirm `firebase-applet-config.json` points to your active Firebase project and that Google Sign-In is enabled in Firebase Authentication.

### 2. Required for Optional Integrations
- **Local Ollama LLM (`qwen3:4b`)**: Install Ollama on your local machine or GPU server (`http://localhost:11434`), pull `qwen3:4b`, and switch `AI_PROVIDER=ollama`.
- **Optional Python/Django + PostGIS Migration**: If you later choose to migrate the backend from Express/Firestore to Django + PostgreSQL/PostGIS, use `docs/ERD.md` and `docs/API.md` as the contract blueprint and provision a dedicated PostGIS database host.
- **Commercial Map Tiles / Elevation APIs**: Default OpenStreetMap tiles are suitable for development and light traffic; for high-volume production traffic, configure a commercial tile provider (e.g., MapTiler or Stadia Maps) with attribution.
- **Live Currency Exchange Feeds**: Current exchange rates in `src/data/nepalData.ts` are transparent benchmark rates; connect a live FX API (e.g., Nepal Rastra Bank or Open Exchange Rates) if real-time FX conversion is needed.

### 3. Required for Production
- **Review & Harden `firestore.rules`**: Audit `firestore.rules`, replace or expand the bootstrapped administrator email list, and enable Firebase App Check.
- **Custom Domain, HTTPS & Authorized Domains**: Add your production domain to Firebase Authentication → Settings → Authorized Domains and serve over HTTPS (required for Service Worker & PWA installation).
- **Secrets & Environment Management**: Store `GEMINI_API_KEY` and any future third-party keys in your cloud secret manager (never commit `.env`).
- **Monitoring & Backups**: Configure scheduled Firestore exports, error monitoring (e.g., Sentry), and uptime alerts for `/api/v1/health`.

### 4. Required for Future Commercial Features
- **Online Payments & Booking Commissions**: Integrate Nepal payment gateways (eSewa, Khalti, ConnectIPS) and international card processing (Stripe) with proper merchant agreements and escrow/refund legal terms.
- **Business Verification Workflow**: Establish manual KYC verification (PAN/VAT registration, Nepal Tourism Board / TAAN license verification) before approving listings as Verified.
- **Multi-Language Localization & Offline Map Packs**: Add Nepali (Devanagari) and international UI translations plus downloadable vector map regions for zero-signal Himalayan treks.
