import json
import math
import re
from datetime import datetime, timedelta, timezone
from typing import Any
import httpx
from django.conf import settings
from .models import Business, ConditionReport, Destination

CURRENCY_RATES_TO_NPR = {
    "NPR": 1,
    "USD": 135,
    "EUR": 146,
    "GBP": 172,
    "AUD": 89,
    "INR": 1.6,
}

ONE_WORD_SYNONYMS: dict[str, list[str]] = {
    "mountain": ["mountains", "himalayas", "peaks", "alpine", "trekking", "views"],
    "cold": ["snow", "alpine", "winter", "glaciers", "high-altitude"],
    "snow": ["cold", "alpine", "glaciers", "winter", "himalayas"],
    "lake": ["lakes", "water", "boating", "phewa", "rara", "peaceful"],
    "nature": ["wildlife", "forest", "lakes", "waterfalls", "hills", "valley"],
    "waterfall": ["waterfalls", "nature", "trekking", "pokhara", "hills"],
    "trekking": ["hiking", "mountains", "trails", "adventure", "himalayas"],
    "peaceful": ["quiet", "spiritual", "retreat", "lakes", "scenic", "tea"],
    "adventure": ["trekking", "paragliding", "rafting", "safari", "mountains"],
    "culture": ["heritage", "temples", "monasteries", "history", "spiritual"],
    "cheap": ["budget", "affordable", "backpacker"],
    "family": ["easy", "accessible", "cultural", "wildlife", "lakes"],
}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def estimate_intercity_hours(start_slug_or_name: str, dest: Destination) -> dict[str, Any]:
    start = (
        Destination.objects.filter(slug=start_slug_or_name).first()
        or Destination.objects.filter(name__icontains=start_slug_or_name).first()
        or Destination.objects.filter(slug="kathmandu-bhaktapur-valley").first()
    )
    if not start or start.slug == dest.slug:
        return {"hours": 0.5, "method": "Local transfer", "note": "Intra-valley / local movement."}
    if dest.slug == "everest-khumbu-namche":
        return {"hours": 5.5, "method": "Flight to Lukla (+ Ramechhap transfer in peak season) + trek", "note": "Weather-dependent mountain flight."}
    if dest.slug == "rara-lake-mugu":
        return {"hours": 6.0, "method": "Domestic flights via Nepalgunj to Talcha + 2.5h walk", "note": "Overland drive takes 2–3 days each way."}
    straight_km = haversine_km(start.lat, start.lng, dest.lat, dest.lng)
    road_hours = max(1.5, round(((straight_km * 1.85) / 32.0) * 2) / 2)
    return {
        "hours": road_hours,
        "method": f"Overland highway (~{road_hours}h)" + (" or ~30 min domestic flight" if straight_km > 110 else ""),
        "note": "Approximate Nepal mountain-highway duration; varies with roadwork and monsoon.",
    }


def calculate_transparent_cost_estimate(
    destination_slugs: list[str],
    days: int = 5,
    travelers: int = 2,
    currency: str = "USD",
    include_guide: bool = False,
    start_location: str = "kathmandu-bhaktapur-valley",
) -> dict[str, Any]:
    days = max(1, min(30, int(days or 5)))
    travelers = max(1, min(20, int(travelers or 1)))
    currency = currency.upper() if currency.upper() in CURRENCY_RATES_TO_NPR else "USD"
    rate = CURRENCY_RATES_TO_NPR[currency]

    dests = list(Destination.objects.filter(slug__in=destination_slugs))
    if not dests:
        first_dest = Destination.objects.first()
        dests = [first_dest] if first_dest else []

    total_entry_fees_pp = sum(d.entry_fee_npr_foreign for d in dests)
    total_hours = 0.0
    prev = start_location or "kathmandu-bhaktapur-valley"
    for d in dests:
        total_hours += estimate_intercity_hours(prev, d)["hours"]
        prev = d.slug

    has_high_trek = any("Trekking" in d.category or d.slug == "mustang-valley" for d in dests)
    rooms = math.ceil(travelers / 2)
    legs = max(1, len(dests))

    def build_tier(name, room_n, food_d, local_d, intercity_leg, act_d, guide_d, other_pct):
        acc = room_n * rooms * days
        food = food_d * travelers * days
        local_t = local_d * travelers * days
        inter_t = intercity_leg * travelers * legs
        act = act_d * travelers * days
        guide = guide_d * days if (include_guide or has_high_trek) else 0
        fees = total_entry_fees_pp * travelers
        sub = acc + food + local_t + inter_t + act + guide + fees
        other = round(sub * other_pct)
        total = sub + other
        per_p = round(total / travelers)
        return {
            "tier": name,
            "accommodationNpr": acc,
            "foodNpr": food,
            "localTransportNpr": local_t,
            "intercityTransportNpr": inter_t,
            "activitiesNpr": act,
            "guideNpr": guide,
            "entryFeesNpr": fees,
            "otherNpr": other,
            "totalNpr": total,
            "perPersonNpr": per_p,
            "totalSelectedCurrency": round(total / rate),
            "perPersonSelectedCurrency": round(per_p / rate),
        }

    return {
        "currency": currency,
        "exchangeRateFromNpr": rate,
        "days": days,
        "travelers": travelers,
        "destinations": [d.name for d in dests],
        "tiers": [
            build_tier("Budget", 2200, 1800, 500, 1800, 600, 3800, 0.08),
            build_tier("Mid-range", 7200, 3400, 1200, 6500, 1800, 5200, 0.10),
            build_tier("Premium", 22000, 6800, 3500, 18500, 4500, 7500, 0.12),
        ],
        "estimatedIntercityHours": round(total_hours, 1),
        "assumptions": [
            f"Double-occupancy room sharing assumed ({rooms} room(s) for {travelers} traveler(s)).",
            "Permit & heritage entry fees reflect foreign-visitor baseline rates; Nepali & SAARC citizens pay lower official tariffs.",
            "Intercity transport assumes tourist bus (Budget), private vehicle / selective flight (Mid-range), and domestic flights / 4WD (Premium).",
            f"Exchange rate benchmark: 1 {currency} ≈ NPR {rate}. Actual bank/card rates fluctuate.",
        ],
        "source": "Nepal Tourism Board Permit Tariffs + 2026 Regional Field Price Bands",
        "lastUpdated": "2026-10-18",
        "confidenceLabel": "Verified Fee + Estimated Daily Bands",
        "disclaimer": "Figures are transparent planning estimates—not guaranteed live supplier quotes.",
    }


def search_and_rank_destinations(
    query: str = "",
    region: str = "all",
    category: str = "all",
    budget_tier: str = "all",
    climate: str = "all",
    season: str = "all",
    interests: list[str] | None = None,
    max_days: int | None = None,
    sort_by: str = "relevance",
) -> list[tuple[Destination, int, list[str]]]:
    qs = Destination.objects.all()
    if region and region != "all":
        qs = qs.filter(region=region)
    if category and category != "all":
        qs = qs.filter(category=category)
    if budget_tier and budget_tier != "all":
        qs = qs.filter(budget_tier=budget_tier)
    if climate and climate != "all":
        qs = qs.filter(climate=climate)
    if max_days and max_days > 0:
        qs = qs.filter(recommended_days__lte=max_days)

    raw_q = (query or "").strip().lower()
    terms: list[str] = []
    for w in re.split(r"[\s,]+", raw_q):
        if w:
            terms.append(w)
            terms.extend(ONE_WORD_SYNONYMS.get(w, []))

    season_map = {
        "spring": ["Mar", "Apr", "May"],
        "monsoon": ["Jun", "Jul", "Aug"],
        "autumn": ["Sep", "Oct", "Nov"],
        "winter": ["Dec", "Jan", "Feb"],
    }

    ranked: list[tuple[Destination, int, list[str]]] = []
    for dest in qs:
        score = 0
        reasons: list[str] = []
        haystack = " ".join([
            dest.name, dest.region, dest.category, dest.short_description,
            dest.climate, dest.budget_tier, dest.difficulty, *(dest.tags or [])
        ]).lower()

        if raw_q:
            direct = raw_q in haystack
            hits = [t for t in terms if t in haystack]
            if not direct and not hits:
                continue
            if direct:
                score += 35
                reasons.append(f'Directly matches "{query}"')
            else:
                score += min(28, len(hits) * 8)
                reasons.append(f"Matches related qualities ({', '.join(dict.fromkeys(hits[:3]))})")

        if season and season != "all":
            months = season_map.get(season.lower(), [season])
            if not any(m in (dest.best_months or []) for m in months):
                continue
            score += 12
            reasons.append(f"Recommended in {season}")

        if interests:
            matched = [i for i in interests if i in (dest.tags or [])]
            if not matched:
                continue
            score += len(matched) * 14
            reasons.append(f"Matches interests: {', '.join(matched[:3])}")

        score += round(dest.rating * 4 + dest.popularity_score * 0.15)
        if not reasons:
            reasons.append(f"Top-rated {dest.category.lower()} in {dest.region} ({dest.visit_duration_label})")
        ranked.append((dest, score, reasons))

    if sort_by == "rating":
        ranked.sort(key=lambda item: item[0].rating, reverse=True)
    elif sort_by == "popularity":
        ranked.sort(key=lambda item: item[0].popularity_score, reverse=True)
    elif sort_by == "cost_asc":
        ranked.sort(key=lambda item: item[0].min_daily_npr)
    elif sort_by == "cost_desc":
        ranked.sort(key=lambda item: item[0].min_daily_npr, reverse=True)
    else:
        ranked.sort(key=lambda item: item[1], reverse=True)
    return ranked


def fetch_live_nepal_weather(lat: float, lng: float, location_name: str) -> dict[str, Any]:
    if not (26.0 <= lat <= 31.0 and 80.0 <= lng <= 89.0):
        raise ValueError("Coordinates must be within Nepal bounds (26–31°N, 80–89°E).")

    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat:.4f}&longitude={lng:.4f}"
        "&current=temperature_2m,weather_code,wind_speed_10m,is_day"
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum"
        "&timezone=Asia%2FKathmandu&forecast_days=7"
    )
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(url)
        resp.raise_for_status()
        raw = resp.json()

    def code_label(code: int) -> str:
        if code == 0:
            return "Clear sky"
        if code <= 3:
            return "Partly cloudy"
        if code <= 48:
            return "Fog or mist"
        if code <= 57:
            return "Light drizzle"
        if code <= 67:
            return "Rain showers"
        if code <= 77:
            return "Snowfall"
        if code <= 82:
            return "Heavy rain showers"
        if code <= 86:
            return "Snow showers"
        return "Thunderstorm risk"

    curr = raw.get("current", {})
    daily_raw = raw.get("daily", {})
    daily = []
    for i, date_str in enumerate(daily_raw.get("time", [])):
        wc = int(daily_raw.get("weather_code", [0])[i] or 0)
        daily.append({
            "date": date_str,
            "tempMaxC": round(daily_raw.get("temperature_2m_max", [0])[i] or 0),
            "tempMinC": round(daily_raw.get("temperature_2m_min", [0])[i] or 0),
            "precipProbMax": round(daily_raw.get("precipitation_probability_max", [0])[i] or 0),
            "snowfallCm": round(float(daily_raw.get("snowfall_sum", [0])[i] or 0), 1),
            "weatherCode": wc,
            "conditionLabel": code_label(wc),
        })

    alerts = []
    if any(d["snowfallCm"] > 0.5 for d in daily):
        alerts.append("Snowfall forecast within 7 days — pack insulated winter layers and verify pass safety.")
    if any(d["precipProbMax"] >= 70 for d in daily):
        alerts.append("High rain probability (>70%) — watch for slippery trails and highway landslide delays.")
    if float(curr.get("wind_speed_10m", 0)) >= 30:
        alerts.append("Strong winds currently measured — check domestic mountain flight schedules.")

    return {
        "locationName": location_name,
        "lat": lat,
        "lng": lng,
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "provider": "Open-Meteo Meteorological Forecast API",
        "current": {
            "temperatureC": round(float(curr.get("temperature_2m", 0))),
            "windSpeedKmh": round(float(curr.get("wind_speed_10m", 0))),
            "weatherCode": int(curr.get("weather_code", 0)),
            "conditionLabel": code_label(int(curr.get("weather_code", 0))),
            "isDay": curr.get("is_day", 1) == 1,
        },
        "daily": daily,
        "alerts": alerts,
        "suitabilityNote": (
            "Forecast shows generally favorable visibility and travel conditions for the coming week."
            if not alerts
            else "Mixed weather windows ahead; prioritize early-morning viewpoints and monitor local advisories."
        ),
    }


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def call_llm(messages: list[dict[str, str]], format_json: bool = False) -> str:
    """Server-side pluggable AI adapter: Ollama (qwen3:4b) primary, optional Gemini fallback."""
    provider = getattr(settings, "AI_PROVIDER", "ollama")
    ollama_url = getattr(settings, "OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    ollama_model = getattr(settings, "OLLAMA_MODEL", "qwen3:4b")
    gemini_key = getattr(settings, "GEMINI_API_KEY", "")

    if provider == "ollama":
        try:
            payload: dict[str, Any] = {
                "model": ollama_model,
                "messages": messages,
                "stream": False,
            }
            if format_json:
                payload["format"] = "json"
            with httpx.Client(timeout=45.0) as client:
                r = client.post(f"{ollama_url}/api/chat", json=payload)
                r.raise_for_status()
                return r.json().get("message", {}).get("content", "")
        except Exception as exc:
            if not gemini_key:
                raise RuntimeError(
                    f"Local Ollama ({ollama_url}, model {ollama_model}) is unreachable and GEMINI_API_KEY is not set: {exc}"
                ) from exc

    if not gemini_key:
        raise RuntimeError("No AI provider configured. Start Ollama (qwen3:4b) or set GEMINI_API_KEY.")

    from google import genai  # lazy import so Ollama-only setups work smoothly

    client = genai.Client(api_key=gemini_key)
    prompt = "\n\n".join(f"{m['role'].upper()}: {m['content']}" for m in messages)
    config = {"response_mime_type": "application/json"} if format_json else None
    resp = client.models.generate_content(model="gemini-4-hydrogen", contents=prompt, config=config)
    return resp.text or ""


def generate_grounded_recommendations(payload: dict[str, Any], serializer_cls) -> dict[str, Any]:
    ranked = search_and_rank_destinations(
        query=payload.get("queryText", ""),
        budget_tier=payload.get("budgetTier") or "all",
        season=payload.get("season") or "all",
        interests=payload.get("interests") or None,
        max_days=payload.get("days"),
    )
    strict = len(ranked) > 0
    top = ranked[:4] if strict else search_and_rank_destinations()[:3]
    brief = [
        {
            "slug": d.slug,
            "name": d.name,
            "region": d.region,
            "climate": d.climate,
            "budgetTier": d.budget_tier,
            "recommendedDays": d.recommended_days,
            "bestMonths": d.best_months,
            "matchReasons": reasons,
        }
        for d, _, reasons in top
    ]
    prompt = (
        f"You are a trustworthy Nepal travel advisor. User request: {payload.get('queryText', '')}.\n"
        f"Verified destinations from PostgreSQL:\n{json.dumps(brief)}\n"
        "Return strict JSON: { summary: string, explanations: [{ slug, whyItFits, practicalTip, uncertaintyNote }] }."
    )
    parsed: dict[str, Any] = {}
    try:
        raw = call_llm([{"role": "user", "content": prompt}], format_json=True)
        parsed = json.loads(_strip_json_fences(raw))
    except Exception:
        parsed = {}

    explanations = {e.get("slug"): e for e in parsed.get("explanations", []) if isinstance(e, dict)}
    return {
        "strictMatched": strict,
        "summary": parsed.get("summary") or "Top verified Nepal destinations matching your preferences.",
        "recommendations": [
            {
                "destination": serializer_cls(d).data,
                "whyItFits": explanations.get(d.slug, {}).get("whyItFits") or ". ".join(reasons),
                "practicalTip": explanations.get(d.slug, {}).get("practicalTip") or d.how_to_reach,
                "uncertaintyNote": explanations.get(d.slug, {}).get("uncertaintyNote")
                or "Verify live weather, road conditions, and official permit tariffs before departure.",
            }
            for d, _, reasons in top
        ],
    }


def generate_grounded_itinerary(payload: dict[str, Any]) -> dict[str, Any]:
    start = datetime.strptime(payload["startDate"], "%Y-%m-%d")
    end = datetime.strptime(payload["endDate"], "%Y-%m-%d")
    diff_days = max(1, min(14, (end - start).days + 1))
    valid_dates = [(start + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(diff_days)]

    slugs = payload.get("destinationSlugs") or []
    dests = list(Destination.objects.filter(slug__in=slugs)) or list(Destination.objects.all()[:3])
    brief = [{"slug": d.slug, "name": d.name, "thingsToDo": d.things_to_do, "minDailyNpr": d.min_daily_npr} for d in dests]
    regen_day = payload.get("regenerateDayNumber")

    prompt = (
        f"Design a realistic {diff_days}-day Nepal itinerary titled '{payload.get('title', 'Nepal Trip')}'. "
        f"Dates: {', '.join(valid_dates)}. Travelers: {payload.get('travelers', 2)}, Budget: {payload.get('budgetTier', 'mid-range')}. "
        f"{'Regenerate ONLY Day ' + str(regen_day) + '.' if regen_day else ''}\n"
        f"Destinations: {json.dumps(brief)}\n"
        "Return JSON: { summary: string, uncertaintyWarnings: string[], days: [{ dayNumber, date, title, destinationSlug, "
        "accommodationArea, transportSuggestion, estimatedTravelTime, estimatedDayCostNpr, practicalNotes, uncertaintyNote, "
        "activities: [{ timeOfDay, title, location, durationHours, estimatedCostNpr, notes }] }] }."
    )
    raw = call_llm([{"role": "user", "content": prompt}], format_json=True)
    data = json.loads(_strip_json_fences(raw))
    days_out = []
    for idx, day in enumerate(data.get("days", [])):
        d_num = int(regen_day) if regen_day else idx + 1
        d_date = valid_dates[min(d_num - 1, len(valid_dates) - 1)]
        acts = []
        for a_idx, a in enumerate(day.get("activities", [])[:4]):
            tod = a.get("timeOfDay") if a.get("timeOfDay") in ("Morning", "Afternoon", "Evening") else ["Morning", "Afternoon", "Evening"][a_idx % 3]
            acts.append({
                "timeOfDay": tod,
                "title": str(a.get("title", "Explore local area"))[:120],
                "location": str(a.get("location", payload.get("startLocation", "Nepal")))[:100],
                "durationHours": max(0.5, min(8.0, float(a.get("durationHours", 2)))),
                "estimatedCostNpr": max(0, int(a.get("estimatedCostNpr", 0))),
                "notes": str(a.get("notes", ""))[:300],
            })
        days_out.append({
            "dayNumber": d_num,
            "date": d_date,
            "title": str(day.get("title", f"Day {d_num} in Nepal"))[:120],
            "destinationSlug": day.get("destinationSlug") or (dests[0].slug if dests else "pokhara-phewa-lake"),
            "accommodationArea": str(day.get("accommodationArea", "Central guesthouse area"))[:120],
            "transportSuggestion": str(day.get("transportSuggestion", payload.get("transportPref", "Local vehicle")))[:180],
            "estimatedTravelTime": str(day.get("estimatedTravelTime", "1–2 hours"))[:80],
            "estimatedDayCostNpr": max(0, int(day.get("estimatedDayCostNpr", 6500))),
            "practicalNotes": str(day.get("practicalNotes", ""))[:400],
            "uncertaintyNote": str(day.get("uncertaintyNote", "Verify local transit schedules and rates before travel."))[:300],
            "activities": acts,
        })
    return {
        "summary": str(data.get("summary", "Draft itinerary ready for review."))[:500],
        "uncertaintyWarnings": list(data.get("uncertaintyWarnings", []))[:6],
        "days": days_out,
    }


def run_grounded_assistant(payload: dict[str, Any]) -> dict[str, Any]:
    message = str(payload.get("message", "")).strip()
    history = payload.get("history", [])[-8:]
    ctx = payload.get("userContext") or {}
    tools_used: list[str] = []
    grounded_facts: list[str] = []

    # Deterministic PostgreSQL grounding before invoking Ollama/Gemini
    matched = search_and_rank_destinations(query=message)[:4]
    if matched:
        tools_used.append("search_destinations")
        grounded_facts.append(
            "Matched Destinations: " + json.dumps([
                {"slug": d.slug, "name": d.name, "bestMonths": d.best_months, "minDailyNpr": d.min_daily_npr}
                for d, _, _ in matched
            ])
        )

    if any(k in message.lower() for k in ("cost", "budget", "price", "usd", "npr", "how much")):
        tools_used.append("calculate_budget")
        est = calculate_transparent_cost_estimate(
            [d.slug for d, _, _ in matched[:2]] or ["pokhara-phewa-lake"],
            days=5,
            travelers=int(ctx.get("travelersCount") or 2),
        )
        grounded_facts.append("Transparent Cost Estimate: " + json.dumps(est["tiers"]))

    if any(k in message.lower() for k in ("road", "highway", "safe", "closure", "landslide", "lukla")):
        tools_used.append("get_road_reports")
        reps = list(ConditionReport.objects.filter(status__in=["open", "verified"])[:5].values("location_name", "category", "description", "status"))
        grounded_facts.append("Active Condition Reports: " + json.dumps(reps))

    if any(k in message.lower() for k in ("hotel", "guide", "restaurant", "stay", "agency", "transport")):
        tools_used.append("search_businesses")
        biz = list(Business.objects.filter(is_verified=True)[:5].values("name", "category", "region", "price_range", "booking_instructions"))
        grounded_facts.append("Verified Local Businesses: " + json.dumps(biz))

    system_msg = (
        "You are the Nepal AI Travel Companion assistant. Answer warmly, concisely, and honestly. "
        "Never invent live road openings, real-time hotel availability, or fabricated weather forecasts. "
        f"User context: interests={ctx.get('interests', [])}, budget={ctx.get('budgetTier', 'flexible')}.\n"
        + ("\n".join(grounded_facts) if grounded_facts else "")
    )
    msgs = [{"role": "system", "content": system_msg}] + [
        {"role": m.get("role", "user"), "content": str(m.get("content", ""))} for m in history
    ] + [{"role": "user", "content": message}]

    reply = call_llm(msgs, format_json=False)
    return {"reply": reply, "toolsExecuted": tools_used, "proposedUpdate": None}
