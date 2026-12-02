# System Architecture — Nepal AI Travel Companion

## High-Level Overview

Nepal AI Travel Companion uses a layered full-stack architecture separating client presentation, offline persistence, server-side API & AI orchestration, and rule-enforced cloud data storage.

```mermaid
flowchart TB
  subgraph Client["Browser / Installable PWA (React 19 + Vite)"]
    UI["Views & Components (Explore, Planner, Assistant, Directory, Business, Admin)"]
    CTX["AppContext (Auth, Real-time State, RBAC)"]
    IDB["IndexedDB Offline Trail Vault (destinations, trips, syncQueue)"]
    SW["Workbox Service Worker (App Shell & Asset Caching)"]
  end

  subgraph Server["Express Backend (server.ts — Port 3000)"]
    API["REST API /api/v1/* (Zod Validation + Rate Limiting)"]
    RANK["Deterministic Search, Synonym Expansion & Cost/Time Engine"]
    AISVC["Pluggable AI Service Layer (server/aiService.ts)"]
  end

  subgraph External["Cloud & External Services"]
    AUTH["Firebase Authentication (Google Sign-In)"]
    FS["Cloud Firestore + Hardened firestore.rules"]
    GEMINI["Gemini API (@google/genai) — Default Live Provider"]
    OLLAMA["Local Ollama (qwen3:4b) — Optional Local Provider"]
    METEO["Open-Meteo Meteorological API (Live Weather)"]
    OSM["OpenStreetMap / Leaflet Map Tiles"]
  end

  UI --> CTX
  UI --> OSM
  CTX --> AUTH
  CTX --> FS
  CTX --> IDB
  UI --> API
  API --> RANK
  API --> AISVC
  AISVC --> GEMINI
  AISVC -.-> OLLAMA
  AISVC --> METEO
```

## Key Architectural Principles

### 1. Grounded AI with Server-Side Execution
- The browser **never** calls LLM endpoints directly and **never** receives API keys.
- `server/aiService.ts` exposes a provider-agnostic adapter (`AI_PROVIDER=gemini` or `AI_PROVIDER=ollama`) with request timeouts, strict Zod schema validation, and graceful fallback messages.
- Recommendation ranking (`searchAndRankDestinations`) and cost/time estimation (`calculateTransparentCostEstimate`) are deterministic and grounded in structured data before any AI explanation is generated.
- Live weather is fetched strictly from Open-Meteo with Nepal coordinate bounds (`lat 26–31`, `lng 80–89`) and is kept visually and structurally separate from seasonal climate guidance.
- The AI Travel Assistant uses 8 backend tools; any itinerary modification is emitted as a staged proposal (`propose_itinerary_update`) requiring explicit user confirmation before persisting.

### 2. Defense-in-Depth Security & Role-Based Access Control
- **Firestore Security Rules (`firestore.rules`)** enforce server-side authentication, ownership (`ownerId == request.auth.uid`), role checks (`isAdmin()`), immutable fields, and field-level schema validation across all 9 collections.
- Frontend role checks only tailor navigation and forms; unauthorized mutations are blocked at the database layer.
- Express routes enforce request body size limits (`1mb`), per-IP rate limiting (`120 req/min` general API, `20 req/min` AI endpoints), strict Zod payload validation, and security headers (`X-Content-Type-Options`, `Referrer-Policy`).

### 3. Offline-First Trail Resilience (PWA)
- `vite-plugin-pwa` generates the Web App Manifest and Workbox service worker for installability and shell caching.
- `src/lib/offlineDb.ts` stores full destination dossiers and planned itineraries inside IndexedDB (`nepal-companion-offline-v1`).
- Condition reports filed while offline are queued in IndexedDB (`syncQueue`) and flushed automatically to Firestore when the browser fires the `online` event.
- UI banners honestly state what works offline (saved dossiers, itineraries, queued reports) versus what requires connectivity (live weather, AI chat, uncached map tiles).
