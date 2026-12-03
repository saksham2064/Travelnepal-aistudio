export type BudgetTier = 'budget' | 'mid-range' | 'luxury';
export type AccountType = 'tourist' | 'business';
export type CurrencyCode = 'NPR' | 'USD' | 'EUR' | 'GBP' | 'INR' | 'AUD';

export interface InterestOption {
  id: string;
  label: string;
  group: 'Nature & Peaks' | 'Adventure & Wildlife' | 'Heritage & Culture' | 'Style & Pace';
  description: string;
  relatedTags: string[];
}

export interface DestinationFAQ {
  question: string;
  answer: string;
}

export interface DestinationRecord {
  id: string;
  slug: string;
  name: string;
  region: string;
  category: string;
  shortDescription: string;
  description: string;
  whyVisit: string[];
  thingsToDo: string[];
  imageUrl: string;
  gallery: string[];
  lat: number;
  lng: number;
  elevationM: number;
  climate: 'Alpine / Cold' | 'Temperate' | 'Subtropical' | 'Trans-Himalayan Arid';
  budgetTier: BudgetTier;
  minDailyNpr: number;
  maxDailyNpr: number;
  recommendedDays: number;
  visitDurationLabel: string;
  difficulty: 'Easy' | 'Moderate' | 'Challenging' | 'Strenuous';
  accessibilityNotes: string;
  travelRequirements: string[];
  bestMonths: string[];
  seasonalGuidance: {
    spring: string;
    monsoon: string;
    autumn: string;
    winter: string;
  };
  howToReach: string;
  roadAndTransportNotes: string;
  safetyNotes: string;
  tags: string[];
  nearbySlugs: string[];
  rating: number;
  popularityScore: number;
  featured: boolean;
  entryFeeNprForeign: number;
  entryFeeNote: string;
  sourceName: string;
  lastVerifiedAt: string;
  faqs: DestinationFAQ[];
}

export interface BusinessRecord {
  id: string;
  ownerId: string;
  name: string;
  category:
    | 'Hotel'
    | 'Guesthouse'
    | 'Hostel'
    | 'Resort'
    | 'Restaurant'
    | 'Cafe'
    | 'Trekking Agency'
    | 'Tour Guide'
    | 'Transport Provider'
    | 'Adventure Operator'
    | 'Local Experience';
  region: string;
  destinationSlug: string;
  description: string;
  priceRange: 'budget' | 'mid-range' | 'premium';
  minPriceNpr: number;
  maxPriceNpr: number;
  contactPhone: string;
  whatsapp: string;
  bookingUrl: string;
  bookingInstructions: string;
  openingHours: string;
  facilities: string[];
  services: string[];
  lat: number;
  lng: number;
  imageUrl: string;
  availabilityNote: string;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  isVerified: boolean;
  rating: number;
  reviewCount: number;
  viewCount: number;
  enquiryCount: number;
  lastUpdatedLabel: string;
}

export interface ItineraryActivity {
  timeOfDay: 'Morning' | 'Afternoon' | 'Evening';
  title: string;
  location: string;
  durationHours: number;
  estimatedCostNpr: number;
  notes: string;
}

export interface ItineraryDay {
  dayNumber: number;
  date: string;
  title: string;
  destinationSlug: string;
  accommodationArea: string;
  transportSuggestion: string;
  estimatedTravelTime: string;
  estimatedDayCostNpr: number;
  practicalNotes: string;
  uncertaintyNote: string;
  activities: ItineraryActivity[];
}

export interface TripRecord {
  id: string;
  ownerId: string;
  title: string;
  startLocation: string;
  region: string;
  destinationSlugs: string[];
  startDate: string;
  endDate: string;
  travelers: number;
  budgetTier: BudgetTier;
  currency: CurrencyCode;
  estimatedTotalNpr: number;
  interests: string[];
  travelStyle: string;
  transportPref: string;
  accommodationPref: string;
  specialRequirements: string;
  days: ItineraryDay[];
  status: 'draft' | 'planned' | 'completed';
  updatedAtIso?: string;
}

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  accountType: AccountType;
  country: string;
  visitorType: 'international' | 'domestic' | '';
  preferredDates: string;
  travelersCount: number;
  budgetTier: BudgetTier | '';
  tripDurationDays: number;
  accommodationType: string;
  travelPace: 'relaxed' | 'balanced' | 'fast' | '';
  transportPref: string;
  interests: string[];
  accessibilityNotes: string;
  language: string;
  onboardingCompleted: boolean;
}

export interface ReviewRecord {
  id: string;
  authorId: string;
  authorName: string;
  targetType: 'destination' | 'business';
  targetId: string;
  businessOwnerId?: string;
  rating: number;
  title: string;
  body: string;
  visitMonth: string;
  moderationStatus: 'approved' | 'flagged' | 'removed';
  businessResponse: string;
  createdAtIso: string;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  reporterType: 'tourist' | 'business' | 'admin';
  category:
    | 'closed_destination'
    | 'incorrect_price'
    | 'road_blockage'
    | 'unsafe_conditions'
    | 'wrong_location'
    | 'incorrect_business'
    | 'outdated_info'
    | 'other';
  targetSlug: string;
  locationName: string;
  description: string;
  status: 'open' | 'verified' | 'resolved' | 'dismissed';
  confidence: 'unverified' | 'community' | 'verified_official';
  adminNotes: string;
  expiresAt: string;
  createdAtIso: string;
}

export interface CostTierBreakdown {
  tier: 'Budget' | 'Mid-range' | 'Premium';
  accommodationNpr: number;
  foodNpr: number;
  localTransportNpr: number;
  intercityTransportNpr: number;
  activitiesNpr: number;
  guideNpr: number;
  entryFeesNpr: number;
  otherNpr: number;
  totalNpr: number;
  perPersonNpr: number;
  totalSelectedCurrency: number;
  perPersonSelectedCurrency: number;
}

export interface CostEstimateResult {
  currency: CurrencyCode;
  exchangeRateFromNpr: number;
  days: number;
  travelers: number;
  destinations: string[];
  tiers: CostTierBreakdown[];
  estimatedIntercityHours: number;
  assumptions: string[];
  source: string;
  lastUpdated: string;
  confidenceLabel: 'Verified Fee + Estimated Daily Bands';
  disclaimer: string;
}

export interface WeatherData {
  locationName: string;
  lat: number;
  lng: number;
  fetchedAt: string;
  provider: 'Open-Meteo Meteorological Forecast API';
  current: {
    temperatureC: number;
    windSpeedKmh: number;
    weatherCode: number;
    conditionLabel: string;
    isDay: boolean;
  };
  daily: {
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipProbMax: number;
    snowfallCm: number;
    weatherCode: number;
    conditionLabel: string;
  }[];
  alerts: string[];
  suitabilityNote: string;
}

// Generated high-fidelity Nepal image assets
export const NEPAL_IMAGES = {
  pokhara: '/src/assets/images/hero_himalayas_annapurna_1796118949394.jpg',
  everest: '/src/assets/images/dest_everest_khumbu_1796118949792.jpg',
  kathmandu: '/src/assets/images/dest_kathmandu_bhaktapur_1796118957100.jpg',
  chitwan: '/src/assets/images/dest_chitwan_wildlife_1796118949228.jpg',
  mustang: '/src/assets/images/dest_mustang_valley_1796118959624.jpg',
  rara: '/src/assets/images/dest_rara_lake_1796118953178.jpg',
} as const;

export const CURRENCY_RATES_PER_1_UNIT_TO_NPR: Record<CurrencyCode, number> = {
  NPR: 1,
  USD: 135,
  EUR: 146,
  GBP: 171,
  AUD: 88,
  INR: 1.6,
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  NPR: 'NPR ',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AUD: 'A$',
  INR: '₹',
};

export function formatCurrency(amountNpr: number, currency: CurrencyCode): string {
  const rate = CURRENCY_RATES_PER_1_UNIT_TO_NPR[currency] || 1;
  const converted = Math.round(amountNpr / rate);
  return `${CURRENCY_SYMBOLS[currency]}${converted.toLocaleString('en-US')}`;
}

export const INTEREST_OPTIONS: InterestOption[] = [
  { id: 'mountains', label: 'Mountains', group: 'Nature & Peaks', description: 'Himalayan panoramas and sunrise viewpoints', relatedTags: ['mountain', 'mountains', 'himalayas', 'peaks', 'views'] },
  { id: 'snow-cold', label: 'Snow & Cold Weather', group: 'Nature & Peaks', description: 'Crisp high-altitude air and alpine snowfields', relatedTags: ['snow', 'cold', 'winter', 'alpine', 'high-altitude'] },
  { id: 'nature', label: 'Nature', group: 'Nature & Peaks', description: 'Forests, valleys, and conservation landscapes', relatedTags: ['nature', 'forest', 'scenic', 'valley', 'greenery'] },
  { id: 'lakes', label: 'Lakes', group: 'Nature & Peaks', description: 'Glacial tarns and serene lakeside towns', relatedTags: ['lake', 'lakes', 'boating', 'water'] },
  { id: 'waterfalls', label: 'Waterfalls', group: 'Nature & Peaks', description: 'Cascading mountain falls and gorges', relatedTags: ['waterfall', 'waterfalls', 'river', 'gorge'] },
  { id: 'trekking', label: 'Trekking', group: 'Adventure & Wildlife', description: 'Multi-day teahouse trails and ridge hikes', relatedTags: ['trekking', 'hiking', 'trail', 'teahouse', 'trek'] },
  { id: 'adventure', label: 'Adventure', group: 'Adventure & Wildlife', description: 'Paragliding, rafting, mountain biking, bungee', relatedTags: ['adventure', 'paragliding', 'rafting', 'biking', 'thrill'] },
  { id: 'wildlife', label: 'Wildlife', group: 'Adventure & Wildlife', description: 'Rhinos, Bengal tigers, birdwatching, safaris', relatedTags: ['wildlife', 'safari', 'jungle', 'national-park', 'birds'] },
  { id: 'culture', label: 'Culture', group: 'Heritage & Culture', description: 'Living Newari, Sherpa, Tharu, and Gurung heritage', relatedTags: ['culture', 'heritage', 'village', 'festivals', 'newari'] },
  { id: 'history', label: 'History', group: 'Heritage & Culture', description: 'Ancient royal palaces, medieval towns, archaeology', relatedTags: ['history', 'unesco', 'architecture', 'medieval', 'palace'] },
  { id: 'temples', label: 'Temples', group: 'Heritage & Culture', description: 'Pagodas, stupas, and sacred monasteries', relatedTags: ['temples', 'temple', 'stupa', 'monastery', 'shrine'] },
  { id: 'spiritual', label: 'Spiritual Experiences', group: 'Heritage & Culture', description: 'Pilgrimage sites, meditation, Buddhist gompas', relatedTags: ['spiritual', 'meditation', 'pilgrimage', 'monastery', 'peaceful'] },
  { id: 'food', label: 'Food', group: 'Heritage & Culture', description: 'Newari feasts, momos, thakali sets, mountain tea', relatedTags: ['food', 'cuisine', 'tea', 'coffee', 'cafes'] },
  { id: 'nightlife', label: 'Nightlife', group: 'Style & Pace', description: 'Live folk & acoustic bars in Thamel and Lakeside', relatedTags: ['nightlife', 'music', 'bars', 'lakeside', 'social'] },
  { id: 'photography', label: 'Photography', group: 'Style & Pace', description: 'Golden hour peaks, street scenes, monasteries', relatedTags: ['photography', 'sunrise', 'sunset', 'scenic', 'landscape'] },
  { id: 'relaxation', label: 'Relaxation', group: 'Style & Pace', description: 'Peaceful hilltop retreats and unhurried pacing', relatedTags: ['relaxation', 'peaceful', 'quiet', 'retreat', 'slow'] },
  { id: 'luxury', label: 'Luxury', group: 'Style & Pace', description: 'Boutique heritage stays and mountain-view resorts', relatedTags: ['luxury', 'resort', 'boutique', 'comfort', 'spa'] },
  { id: 'shopping', label: 'Shopping', group: 'Style & Pace', description: 'Handwoven pashmina, thangka art, pottery, trekking gear', relatedTags: ['shopping', 'crafts', 'markets', 'pottery', 'souvenirs'] },
  { id: 'local-experiences', label: 'Local Experiences', group: 'Style & Pace', description: 'Homestays, pottery workshops, tea estates, village walks', relatedTags: ['local', 'homestay', 'village', 'authentic', 'community'] },
  { id: 'family-friendly', label: 'Family-Friendly', group: 'Style & Pace', description: 'Accessible drives, gentle walks, safe educational stops', relatedTags: ['family', 'family-friendly', 'accessible', 'easy', 'kids'] },
];

export const ONE_WORD_SYNONYMS: Record<string, string[]> = {
  mountain: ['mountains', 'himalayas', 'peaks', 'sunrise', 'alpine', 'trekking'],
  mountains: ['mountain', 'himalayas', 'peaks', 'sunrise', 'alpine'],
  cold: ['snow', 'snow-cold', 'alpine', 'high-altitude', 'winter'],
  snow: ['cold', 'snow-cold', 'alpine', 'high-altitude', 'winter', 'mountains'],
  lake: ['lakes', 'boating', 'water', 'phewa', 'rara', 'peaceful'],
  lakes: ['lake', 'boating', 'water', 'peaceful'],
  nature: ['forest', 'wildlife', 'lakes', 'waterfalls', 'valley', 'scenic'],
  waterfall: ['waterfalls', 'gorge', 'nature', 'river'],
  waterfalls: ['waterfall', 'gorge', 'nature', 'river'],
  trekking: ['trek', 'hiking', 'trail', 'mountains', 'teahouse'],
  peaceful: ['relaxation', 'quiet', 'spiritual', 'lake', 'retreat', 'nature'],
  adventure: ['paragliding', 'rafting', 'trekking', 'biking', 'thrill'],
  culture: ['heritage', 'temples', 'history', 'local-experiences', 'unesco'],
  cheap: ['budget', 'affordable', 'backpacker'],
  budget: ['cheap', 'affordable', 'hostel'],
  family: ['family-friendly', 'easy', 'accessible', 'kids'],
  wildlife: ['safari', 'jungle', 'rhino', 'chitwan', 'birds'],
  food: ['cuisine', 'newari', 'thakali', 'tea', 'cafes'],
  spiritual: ['temples', 'monastery', 'buddhist', 'pilgrimage', 'lumbini'],
  luxury: ['resort', 'boutique', 'comfort'],
};

export const SEED_DESTINATIONS: DestinationRecord[] = [
  {
    id: 'dest-pokhara',
    slug: 'pokhara-phewa-lake',
    name: 'Pokhara & Phewa Lake',
    region: 'Gandaki Province',
    category: 'Lakes & Mountains',
    shortDescription: 'Relaxed lakeside gateway to the Annapurna massif with mirror-like mountain reflections, waterfalls, and soft adventure.',
    description: 'Set in a lush valley at 822m, Pokhara pairs dramatic close-up views of Machapuchare (Fishtail) and the Annapurna range with tranquil lakeside strolling. It serves as both a restorative retreat and the primary trailhead for Annapurna treks, offering boating on Phewa Lake, sunrise vistas from Sarangkot, Davis Falls, and lakeside cafes.',
    whyVisit: [
      'Unobstructed views of three 8,000m Himalayan massifs without high-altitude exertion.',
      'Ideal balance of peaceful lakeside cafes, waterfalls, caves, and paragliding.',
      'Easy domestic flight or scenic highway access from Kathmandu.'
    ],
    thingsToDo: [
      'Row a wooden boat across Phewa Lake to Tal Barahi Temple',
      'Catch sunrise over Annapurna and Dhaulagiri from Sarangkot hill',
      'Hike up to the World Peace Pagoda (Shanti Stupa) for panoramic valley views',
      'Visit Devi’s Fall (Patale Chhango) and Gupteshwor Mahadev Cave',
      'Try tandem paragliding or explore Begnas Lake for quieter waters'
    ],
    imageUrl: NEPAL_IMAGES.pokhara,
    gallery: [NEPAL_IMAGES.pokhara, NEPAL_IMAGES.rara, NEPAL_IMAGES.mustang],
    lat: 28.2096,
    lng: 83.9856,
    elevationM: 822,
    climate: 'Temperate',
    budgetTier: 'mid-range',
    minDailyNpr: 3800,
    maxDailyNpr: 14000,
    recommendedDays: 3,
    visitDurationLabel: '2–4 days',
    difficulty: 'Easy',
    accessibilityNotes: 'Flat paved Lakeside promenade, paved road access to Sarangkot and World Peace Pagoda parking; wheelchair-friendly hotels available.',
    travelRequirements: ['No trekking permit required for Pokhara city and nearby hills', 'ACAP permit required only if continuing into Annapurna Conservation Area'],
    bestMonths: ['Oct', 'Nov', 'Dec', 'Feb', 'Mar', 'Apr'],
    seasonalGuidance: {
      spring: 'Warm days (22–28°C), blooming rhododendrons on nearby ridges, occasional afternoon haze.',
      monsoon: 'Heavy rainfall (Jun–Sep), lush green hills and roaring waterfalls, mountain peaks frequently cloud-covered.',
      autumn: 'Crispest mountain visibility of the year, comfortable temperatures (18–25°C), peak festival energy.',
      winter: 'Cool mornings (6–8°C) and clear sunny afternoons (18–20°C) with sharp snow-capped views.'
    },
    howToReach: '25-minute domestic flight from Kathmandu (TIA to Pokhara International Airport) or 6–8 hours by tourist bus / private car along the Prithvi Highway.',
    roadAndTransportNotes: 'Prithvi Highway upgrades between Mugling and Pokhara can add 1–2 hours during daytime roadwork; check recent user road reports before driving.',
    safetyNotes: 'Verify licensed operators before paragliding or zip-lining. Use life jackets when boating on Phewa Lake during afternoon gusts.',
    tags: ['mountains', 'lakes', 'waterfalls', 'adventure', 'relaxation', 'family-friendly', 'photography', 'nightlife', 'food', 'nature', 'budget'],
    nearbySlugs: ['ghorepani-poon-hill', 'bandipur-hilltop', 'mustang-valley'],
    rating: 4.8,
    popularityScore: 98,
    featured: true,
    entryFeeNprForeign: 100,
    entryFeeNote: 'City access is free; Devi’s Fall & Peace Stupa viewpoints carry nominal local fees (NPR 100–300).',
    sourceName: 'Nepal Tourism Board & Field Verification',
    lastVerifiedAt: '2026-10-15',
    faqs: [
      { question: 'Is Pokhara suitable for first-time visitors and families?', answer: 'Yes. It has gentle elevation (822m), reliable hospitals, pedestrian lakeside paths, and options ranging from budget hostels to quiet resorts.' },
      { question: 'When are mountain views clearest in Pokhara?', answer: 'October through December and February through April typically deliver the clearest early-morning Annapurna views.' }
    ]
  },
  {
    id: 'dest-kathmandu-bhaktapur',
    slug: 'kathmandu-bhaktapur-valley',
    name: 'Kathmandu & Bhaktapur Heritage Valley',
    region: 'Bagmati Province',
    category: 'Culture & Heritage',
    shortDescription: 'Seven UNESCO World Heritage ensembles uniting medieval Newari brick squares, sacred stupas, artisan courtyards, and vibrant food.',
    description: 'The Kathmandu Valley is Nepal’s living cultural heart. Beyond bustling Thamel, pedestrian-friendly Bhaktapur and Patan Durbar Squares preserve centuries-old carved timber pagodas, pottery squares, and courtyard monasteries. Sacred sites like Boudhanath Stupa, Swayambhunath, and Pashupatinath anchor daily spiritual life.',
    whyVisit: [
      'Concentrated UNESCO heritage architecture spanning Lichhavi and Malla eras.',
      'Unmatched culinary scene from authentic Newari samay baji to artisanal Himalayan coffee.',
      'Direct access to trekking gear outfitters, licensed guides, and national transit hubs.'
    ],
    thingsToDo: [
      'Walk the car-free brick lanes of Bhaktapur Durbar Square and Pottery Square',
      'Join evening kora (circumambulation) around Boudhanath Stupa',
      'Explore Patan Museum and hand-hammered metalwork workshops in Lalitpur',
      'Climb to Swayambhunath (Monkey Temple) for valley sunset views',
      'Sample traditional Newari cuisine and fresh Juju Dhau (king curd) in Bhaktapur'
    ],
    imageUrl: NEPAL_IMAGES.kathmandu,
    gallery: [NEPAL_IMAGES.kathmandu, NEPAL_IMAGES.pokhara, NEPAL_IMAGES.mustang],
    lat: 27.6710,
    lng: 85.4298,
    elevationM: 1400,
    climate: 'Temperate',
    budgetTier: 'budget',
    minDailyNpr: 3200,
    maxDailyNpr: 15000,
    recommendedDays: 3,
    visitDurationLabel: '2–3 days',
    difficulty: 'Easy',
    accessibilityNotes: 'Major squares have flat brick paving though narrow steps exist at older temples; Swayambhunath has a road to the west entrance with fewer stairs.',
    travelRequirements: ['Nepal tourist visa available on arrival at Tribhuvan International Airport', 'Municipal heritage entry tickets required at Durbar Squares and Pashupatinath'],
    bestMonths: ['Sep', 'Oct', 'Nov', 'Feb', 'Mar', 'Apr', 'May'],
    seasonalGuidance: {
      spring: 'Pleasant warmth (20–27°C), vibrant festivals including Holi and Bisket Jatra in Bhaktapur.',
      monsoon: 'Warm and humid with frequent afternoon downpours; dramatic clouds and green terraces.',
      autumn: 'Dry sunny days and Nepal’s major festivals (Dashain & Tihar) illuminating the cities.',
      winter: 'Chilly mornings and evenings (3–6°C) with bright midday sun (17–19°C); pack warm layers indoors.'
    },
    howToReach: 'Arrive directly at Tribhuvan International Airport (KTM). Bhaktapur is 35–50 minutes east by taxi; Patan is 20 minutes south.',
    roadAndTransportNotes: 'Urban traffic is heavy between 9:00–11:00 and 16:30–19:00. Ride-hailing apps (Pathao/InDrive) and metered taxis are widely used.',
    safetyNotes: 'Carry a reusable filter bottle (avoid tap water) and wear a light dust mask along busy ring-road corridors.',
    tags: ['culture', 'history', 'temples', 'spiritual', 'food', 'shopping', 'photography', 'family-friendly', 'local-experiences', 'nightlife', 'budget'],
    nearbySlugs: ['nagarkot-dhulikhel', 'langtang-valley', 'chitwan-national-park'],
    rating: 4.7,
    popularityScore: 95,
    featured: true,
    entryFeeNprForeign: 1800,
    entryFeeNote: 'Bhaktapur Durbar Square entry is approx. NPR 1,800 (SAARC/Nepali lower); Patan & Kathmandu squares approx. NPR 1,000 each.',
    sourceName: 'Department of Archaeology & Local Municipal Tariffs',
    lastVerifiedAt: '2026-10-12',
    faqs: [
      { question: 'How many days should I spend in the Kathmandu Valley?', answer: 'Two to three full days allows you to visit Kathmandu, Patan, Boudhanath, and Bhaktapur at an unhurried pace.' },
      { question: 'Is Bhaktapur worth staying overnight?', answer: 'Yes—staying one night in Bhaktapur lets you experience the quiet temple squares at dawn and dusk after day-trippers depart.' }
    ]
  },
  {
    id: 'dest-everest-khumbu',
    slug: 'everest-khumbu-namche',
    name: 'Khumbu Valley & Namche Bazaar',
    region: 'Koshi Province (Solukhumbu)',
    category: 'High-Altitude Trekking',
    shortDescription: 'Iconic Sherpa alpine trails through suspension bridges, ancient monasteries, and towering vistas of Everest and Ama Dablam.',
    description: 'The Khumbu region delivers one of the world’s premier high-mountain journeys. Starting from Lukla (2,860m), stone trails climb through pine forests and glacial rivers to Namche Bazaar (3,440m), Tengboche Monastery, and onward toward Everest Base Camp (5,364m) and Kala Patthar.',
    whyVisit: [
      'Unrivaled high-alpine scenery featuring Mount Everest, Lhotse, Nuptse, and Ama Dablam.',
      'Deeply rooted Sherpa hospitality, bakeries, and historic Buddhist monasteries.',
      'Flexible itineraries ranging from 6-day Everest View treks to 12–14 day Base Camp expeditions.'
    ],
    thingsToDo: [
      'Acclimatize at Namche Bazaar and hike to Everest View Hotel (3,880m)',
      'Visit Tengboche Monastery during afternoon chanting',
      'Cross the iconic Hillary Suspension Bridge above the Dudh Koshi gorge',
      'Trek to Everest Base Camp and watch sunrise from Kala Patthar (5,545m)'
    ],
    imageUrl: NEPAL_IMAGES.everest,
    gallery: [NEPAL_IMAGES.everest, NEPAL_IMAGES.mustang, NEPAL_IMAGES.rara],
    lat: 27.8069,
    lng: 86.7140,
    elevationM: 3440,
    climate: 'Alpine / Cold',
    budgetTier: 'mid-range',
    minDailyNpr: 5500,
    maxDailyNpr: 18000,
    recommendedDays: 10,
    visitDurationLabel: '6–14 days',
    difficulty: 'Challenging',
    accessibilityNotes: 'Steep stone staircases and high altitude; requires good cardiovascular fitness and mandatory acclimatization days.',
    travelRequirements: ['Khumbu Pasang Lhamu Rural Municipality Permit (NPR 3,000)', 'Sagarmatha National Park Entry Permit (NPR 3,000)', 'Travel insurance covering high-altitude emergency evacuation up to 5,500m+'],
    bestMonths: ['Mar', 'Apr', 'May', 'Oct', 'Nov'],
    seasonalGuidance: {
      spring: 'Clear mornings, warmer daytime trekking, climbing expedition tents visible at Base Camp.',
      monsoon: 'Frequent Lukla flight delays due to cloud cover; leeches on lower trails; limited peak views.',
      autumn: 'Gold-standard trekking season with crisp blue skies, dry trails, and freezing nights above 4,000m.',
      winter: 'Very cold (-10°C to -20°C nights) with snow on upper passes; quiet trails and crystal-clear skies.'
    },
    howToReach: 'Short mountain flight to Tenzing-Hillary Airport (Lukla). During peak Oct–Nov and Mar–May, flights often operate from Ramechhap (Manthali, 4–5 hrs drive from Kathmandu).',
    roadAndTransportNotes: 'Weather delays on Lukla flights are common; always build 1–2 buffer days into international flight connections.',
    safetyNotes: 'Follow gradual altitude gain guidelines (max 300–500m sleeping elevation gain/day above 3,000m). Recognize Acute Mountain Sickness (AMS) symptoms immediately.',
    tags: ['mountains', 'snow-cold', 'trekking', 'adventure', 'photography', 'spiritual', 'culture', 'nature'],
    nearbySlugs: ['langtang-valley', 'kathmandu-bhaktapur-valley'],
    rating: 4.9,
    popularityScore: 96,
    featured: true,
    entryFeeNprForeign: 6000,
    entryFeeNote: 'Combined Sagarmatha National Park (NPR 3,000) + Khumbu Local Permit (NPR 3,000) for foreign nationals.',
    sourceName: 'Sagarmatha National Park & TAAN Guidelines',
    lastVerifiedAt: '2026-10-18',
    faqs: [
      { question: 'Can I see Mount Everest without trekking all the way to Base Camp?', answer: 'Yes. A 5–7 day trek to Namche Bazaar and Syangboche (Everest View) provides sweeping views of Everest and Ama Dablam.' },
      { question: 'Are teahouses open year-round?', answer: 'Most teahouses up to Namche and Tengboche stay open year-round; higher villages (Lobuche, Gorak Shep) have reduced lodges in Jan–Feb.' }
    ]
  },
  {
    id: 'dest-chitwan',
    slug: 'chitwan-national-park',
    name: 'Chitwan National Park',
    region: 'Bagmati / Gandaki Terai',
    category: 'Wildlife & Jungle',
    shortDescription: 'UNESCO subtropical riverine sanctuary home to greater one-horned rhinoceros, gharials, elephants, and rich Tharu heritage.',
    description: 'Descending into Nepal’s southern Terai lowlands (150m), Chitwan National Park contrasts sharply with the high Himalayas. Misty dugout canoe rides along the Rapti River, open-jeep jungle safaris through sal forest and elephant grass, and warm evenings in Sauraha or quieter Meghauli make it ideal for families and wildlife photographers.',
    whyVisit: [
      'One of Asia’s most reliable parks for spotting endangered one-horned rhinoceros in the wild.',
      'Warm subtropical climate offers a comfortable break after cold mountain treks.',
      'Engaging Tharu community cultural museums and sustainable eco-lodges.'
    ],
    thingsToDo: [
      'Sunrise dugout canoe glide along the Rapti River watching mugger crocodiles and kingfishers',
      'Half-day guided jeep safari into core grassland and riverine habitats',
      'Guided jungle walking safari with certified naturalist trackers',
      'Visit the Tharu Cultural Museum and sunset riverside viewing in Sauraha or Meghauli'
    ],
    imageUrl: NEPAL_IMAGES.chitwan,
    gallery: [NEPAL_IMAGES.chitwan, NEPAL_IMAGES.pokhara, NEPAL_IMAGES.rara],
    lat: 27.5291,
    lng: 84.3542,
    elevationM: 150,
    climate: 'Subtropical',
    budgetTier: 'mid-range',
    minDailyNpr: 4200,
    maxDailyNpr: 22000,
    recommendedDays: 2,
    visitDurationLabel: '2–3 days',
    difficulty: 'Easy',
    accessibilityNotes: 'Flat terrain throughout Sauraha and Meghauli; jeep safaris and many eco-resorts accommodate children and older travelers comfortably.',
    travelRequirements: ['Chitwan National Park Entry Permit (NPR 2,000/day for foreign visitors; lower for SAARC/Nepali)', 'Licensed park naturalist mandatory for walking safaris'],
    bestMonths: ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
    seasonalGuidance: {
      spring: 'Warm to hot (28–36°C); cut elephant grass in Feb–Apr makes rhino and tiger sightings easier.',
      monsoon: 'Hot and wet; core jeep tracks close from mid-June to late September due to flooding.',
      autumn: 'Comfortable temperatures (24–30°C), clear rivers, and prime bird migration.',
      winter: 'Misty cool mornings (8–12°C) warming to pleasant sunny afternoons (22–25°C).'
    },
    howToReach: '20-minute flight from Kathmandu or Pokhara to Bharatpur Airport (BHR) followed by a 30-minute drive to Sauraha, or 4.5–6 hours by highway bus/car.',
    roadAndTransportNotes: 'Narayangadh–Mugling highway is prone to monsoon landslides; confirm road clearance before overland travel June–September.',
    safetyNotes: 'Maintain respectful wildlife distances, avoid bright clothing on walking safaris, and choose ethical non-riding elephant sanctuaries.',
    tags: ['wildlife', 'nature', 'family-friendly', 'relaxation', 'culture', 'photography', 'luxury', 'local-experiences'],
    nearbySlugs: ['lumbini-sacred-garden', 'pokhara-phewa-lake', 'bandipur-hilltop'],
    rating: 4.7,
    popularityScore: 91,
    featured: true,
    entryFeeNprForeign: 2000,
    entryFeeNote: 'NPR 2,000 per person per day for foreign nationals (NPR 1,000 SAARC, NPR 150 Nepali).',
    sourceName: 'Department of National Parks & Wildlife Conservation (DNPWC)',
    lastVerifiedAt: '2026-10-10',
    faqs: [
      { question: 'Is Chitwan safe for children?', answer: 'Yes. Jeep safaris, canoe trips, and riverside lodges are very popular with families.' },
      { question: 'When are jeep safaris closed?', answer: 'Core park jeep tracks typically close during peak monsoon (mid-June through late September); buffer-zone walks and canoes may still run.' }
    ]
  },
  {
    id: 'dest-mustang',
    slug: 'mustang-valley',
    name: 'Mustang Valley (Jomsom, Kagbeni & Lo Manthang)',
    region: 'Gandaki Province (Mustang)',
    category: 'Trans-Himalayan Desert & Culture',
    shortDescription: 'Dramatic wind-sculpted ochre canyons, medieval Tibetan Buddhist walled villages, apple orchards, and stark Himalayan skies.',
    description: 'Carved by the Kali Gandaki River—the world’s deepest gorge—Mustang sits in the Himalayan rain shadow behind Annapurna and Dhaulagiri. Lower Mustang (Marpha, Jomsom, Kagbeni, Muktinath) is accessible by 4WD or trail, while Upper Mustang (Lo Manthang) preserves cliffside sky caves and centuries-old monastic art.',
    whyVisit: [
      'Rain-shadow microclimate makes Mustang one of the best summer/monsoon destinations in Nepal.',
      'Unforgettable arid canyon geology juxtaposed with snow-capped Nilgiri and Dhaulagiri.',
      'Living Tibetan Buddhist monasteries, apple brandy orchards in Marpha, and sacred Muktinath.'
    ],
    thingsToDo: [
      'Wander the stone-flagged alleys and apple orchards of Marpha village',
      'Visit the sacred pilgrimage temple complex at Muktinath (3,710m)',
      'Explore the medieval mud-brick gateway village of Kagbeni',
      'Journey north (with restricted permit) to the walled city of Lo Manthang and Chhoser sky caves'
    ],
    imageUrl: NEPAL_IMAGES.mustang,
    gallery: [NEPAL_IMAGES.mustang, NEPAL_IMAGES.everest, NEPAL_IMAGES.pokhara],
    lat: 28.8147,
    lng: 83.7819,
    elevationM: 2810,
    climate: 'Trans-Himalayan Arid',
    budgetTier: 'mid-range',
    minDailyNpr: 5000,
    maxDailyNpr: 20000,
    recommendedDays: 5,
    visitDurationLabel: '4–8 days',
    difficulty: 'Moderate',
    accessibilityNotes: 'Lower Mustang (Marpha, Jomsom, Muktinath) is reachable by paved/gravel 4WD road; high elevation (2,700–3,800m) requires pacing.',
    travelRequirements: ['ACAP Permit (NPR 3,000) for Lower Mustang', 'Upper Mustang (north of Kagbeni) requires Restricted Area Permit (USD 500 for 10 days) + licensed guide'],
    bestMonths: ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
    seasonalGuidance: {
      spring: 'Crisp sunny skies, blossoming apple orchards in April, strong afternoon valley winds.',
      monsoon: 'Rain-shadow dry zone (great upper valley conditions), though lower Beni–Tatopani access road can face landslides.',
      autumn: 'Harvest season for Mustang apples, golden poplar trees, crisp cold nights.',
      winter: 'Heavy snow often closes Upper Mustang passes; Lower Mustang remains cold and stark.'
    },
    howToReach: '20-minute early-morning flight from Pokhara to Jomsom (weather-dependent), or 6–8 hour scenic 4WD jeep drive via Beni and Tatopani.',
    roadAndTransportNotes: 'Strong midday winds halt Jomsom flights after ~10:00 AM. Beni–Jomsom corridor is steadily improving but still has rough stretches near Rupse Falls.',
    safetyNotes: 'Carry windproof layers and sun protection—UV exposure and afternoon dust winds are intense.',
    tags: ['mountains', 'snow-cold', 'culture', 'history', 'spiritual', 'temples', 'photography', 'adventure', 'trekking', 'local-experiences'],
    nearbySlugs: ['pokhara-phewa-lake', 'ghorepani-poon-hill'],
    rating: 4.9,
    popularityScore: 93,
    featured: true,
    entryFeeNprForeign: 3000,
    entryFeeNote: 'Lower Mustang requires ACAP (NPR 3,000). Upper Mustang restricted permit is USD 500 (10 days) via a registered agency.',
    sourceName: 'Department of Immigration & ACAP',
    lastVerifiedAt: '2026-10-16',
    faqs: [
      { question: 'Do I need the $500 permit to visit Jomsom, Marpha, and Muktinath?', answer: 'No. The $500 Restricted Area Permit applies only north of Kagbeni (Upper Mustang / Lo Manthang). Lower Mustang only needs the NPR 3,000 ACAP permit.' }
    ]
  },
  {
    id: 'dest-rara-lake',
    slug: 'rara-lake-mugu',
    name: 'Rara Lake National Park',
    region: 'Karnali Province (Mugu)',
    category: 'Remote Alpine Lake',
    shortDescription: 'Nepal’s largest and deepest alpine lake—a vast turquoise mirror ringed by pine forests and untouched Himalayan stillness.',
    description: 'Tucked in far-western Karnali at 2,990m, Rara Lake offers rare solitude far from Nepal’s busiest circuits. Ringed by blue pine, spruce, and juniper forests, the lake shifts color throughout the day and is crowned by the panoramic viewpoint at Murma Top (3,700m).',
    whyVisit: [
      'Unspoiled turquoise alpine waters with a fraction of the crowds of central Nepal.',
      'Pristine pine forest loop trail (~15 km) and birdlife sanctuary.',
      'Authentic glimpse into western Himalayan mountain culture.'
    ],
    thingsToDo: [
      'Walk the peaceful shoreline loop around Rara Lake',
      'Hike up to Murma Top for a full 360-degree view of the lake and Saipal range',
      'Row quietly across the crystal-clear water in a park boat',
      'Spot Himalayan black bears, red pandas (rare), and migratory waterfowl'
    ],
    imageUrl: NEPAL_IMAGES.rara,
    gallery: [NEPAL_IMAGES.rara, NEPAL_IMAGES.everest, NEPAL_IMAGES.pokhara],
    lat: 29.5290,
    lng: 82.0920,
    elevationM: 2990,
    climate: 'Alpine / Cold',
    budgetTier: 'mid-range',
    minDailyNpr: 4800,
    maxDailyNpr: 13500,
    recommendedDays: 4,
    visitDurationLabel: '4–6 days',
    difficulty: 'Moderate',
    accessibilityNotes: 'Requires flight to Talcha Airport (plus 2–3 hr walk/horseback) or multi-day rugged Karnali Highway overland journey.',
    travelRequirements: ['Rara National Park Entry Permit (NPR 3,000 foreign / NPR 100 Nepali)', 'Limited ATMs—carry sufficient NPR cash from Nepalgunj or Kathmandu'],
    bestMonths: ['Apr', 'May', 'Sep', 'Oct', 'Nov'],
    seasonalGuidance: {
      spring: 'Wildflowers and rhododendrons bloom across surrounding meadows; brisk mornings.',
      monsoon: 'Slippery dirt roads and frequent Talcha flight cancellations.',
      autumn: 'Crystal-clear skies, golden meadows, and calm mirror reflections.',
      winter: 'Heavy snowfall blankets the pine forest in January–February; stunning but bitterly cold with minimal lodge heating.'
    },
    howToReach: 'Fly Kathmandu → Nepalgunj (55 min), overnight, then early morning mountain flight Nepalgunj → Talcha (35 min), followed by a 2.5-hour scenic forest walk to the lake.',
    roadAndTransportNotes: 'Overland Karnali Highway takes 2–3 days each way from Nepalgunj and is rough; allow schedule buffer for Talcha flights.',
    safetyNotes: 'Basic medical facilities only; pack personal medication, warm down jacket, and offline saved guides as mobile reception is patchy.',
    tags: ['lakes', 'nature', 'mountains', 'snow-cold', 'peaceful', 'relaxation', 'photography', 'wildlife', 'trekking'],
    nearbySlugs: ['pokhara-phewa-lake'],
    rating: 4.8,
    popularityScore: 84,
    featured: true,
    entryFeeNprForeign: 3000,
    entryFeeNote: 'Rara National Park entry NPR 3,000 for foreign visitors, NPR 1,500 SAARC, NPR 100 Nepali.',
    sourceName: 'DNPWC & Karnali Field Notes',
    lastVerifiedAt: '2026-09-28',
    faqs: [
      { question: 'Are there hotels right on Rara Lake?', answer: 'Only a small number of modest lakeside lodges and homestays in nearby Murma village exist inside/near the park—book in advance during Oct and Apr.' }
    ]
  },
  {
    id: 'dest-poon-hill',
    slug: 'ghorepani-poon-hill',
    name: 'Ghorepani & Poon Hill Trek',
    region: 'Gandaki Province (Annapurna)',
    category: 'Short Himalayan Trek',
    shortDescription: 'Nepal’s most rewarding short mountain trek through ancient rhododendron forests to a 3,210m sunrise panorama.',
    description: 'Ideal for first-time trekkers, families with active teens, or travelers with 4–5 days, the Ghorepani–Poon Hill circuit winds through stone-built Gurung and Magar villages (Ulleri, Ghorepani, Tadapani, Ghandruk) before cresting Poon Hill for golden sunrise views over Dhaulagiri and Annapurna South.',
    whyVisit: [
      'Delivers iconic 8,000m Himalayan panoramas in just 3–5 days from Pokhara.',
      'Comfortable teahouses with hot showers and warm dining rooms.',
      'Moderate elevation (max 3,210m) keeps altitude sickness risk very low.'
    ],
    thingsToDo: [
      'Watch first light hit Dhaulagiri (8,167m) and Annapurna I from Poon Hill tower',
      'Walk through blooming red & pink rhododendron forests in March–April',
      'Stay in traditional slate-roofed Gurung village of Ghandruk',
      'Soak tired legs at Jhinu Danda natural hot springs (optional extension)'
    ],
    imageUrl: NEPAL_IMAGES.everest,
    gallery: [NEPAL_IMAGES.everest, NEPAL_IMAGES.pokhara],
    lat: 28.4000,
    lng: 83.6889,
    elevationM: 3210,
    climate: 'Alpine / Cold',
    budgetTier: 'budget',
    minDailyNpr: 3200,
    maxDailyNpr: 8500,
    recommendedDays: 4,
    visitDurationLabel: '3–5 days',
    difficulty: 'Moderate',
    accessibilityNotes: 'Well-maintained stone staircases (notably ~3,200 steps at Ulleri); mules and porters available if needed.',
    travelRequirements: ['Annapurna Conservation Area Permit (ACAP, NPR 3,000)', 'Check current TIMS/licensed guide policy at Nepal Tourism Board Pokhara before departure'],
    bestMonths: ['Feb', 'Mar', 'Apr', 'May', 'Oct', 'Nov', 'Dec'],
    seasonalGuidance: {
      spring: 'Peak rhododendron bloom in March–April; pleasant temperatures.',
      monsoon: 'Wet trails and leeches; misty forest charm but obscured peaks.',
      autumn: 'Clear crisp mornings and busy social teahouses.',
      winter: 'Fresh snow dustings on Ghorepani & Poon Hill—cold mornings (-2°C) with crisp blue skies.'
    },
    howToReach: '1.5–2 hour drive from Pokhara to Nayapul or Hile/Ulleri trailhead by taxi or local jeep.',
    roadAndTransportNotes: 'Jeep tracks now reach Ulleri and Ghandruk, allowing trekkers to tailor walking duration from 2 to 5 days.',
    safetyNotes: 'Bring trekking poles for steep stone descents and warm windproof gloves for pre-dawn Poon Hill ascent.',
    tags: ['mountains', 'snow-cold', 'trekking', 'nature', 'waterfalls', 'culture', 'photography', 'budget', 'local-experiences'],
    nearbySlugs: ['pokhara-phewa-lake', 'mustang-valley'],
    rating: 4.8,
    popularityScore: 92,
    featured: false,
    entryFeeNprForeign: 3000,
    entryFeeNote: 'ACAP permit NPR 3,000 (SAARC NPR 1,000) plus small municipal viewpoint fee (~NPR 150) at Poon Hill.',
    sourceName: 'ACAP Pokhara Office',
    lastVerifiedAt: '2026-10-14',
    faqs: [
      { question: 'Is Poon Hill doable on a limited budget in 4–5 days?', answer: 'Yes—it is one of Nepal’s best value mountain treks, easily completed in 4 days from Pokhara with affordable teahouse rooms and dal bhat meals.' }
    ]
  },
  {
    id: 'dest-langtang',
    slug: 'langtang-valley',
    name: 'Langtang Valley & Kyanjin Gompa',
    region: 'Bagmati Province (Rasuwa)',
    category: 'High-Altitude Trekking',
    shortDescription: 'Closest glacier-ringed Himalayan trekking valley to Kathmandu, famous for Tamang culture, yak cheese, and towering Langtang Lirung.',
    description: 'Only a day’s drive north of Kathmandu, Langtang National Park rises rapidly from bamboo and oak forests (red panda habitat) into a dramatic U-shaped glacial valley framed by 7,000m snow peaks. Kyanjin Gompa (3,870m) offers day hikes to Kyanjin Ri and Tserko Ri with zero domestic flights required.',
    whyVisit: [
      'No domestic flights needed—avoids Lukla weather cancellations.',
      'Rebuilt warm Tamang community teahouses and artisanal yak-cheese dairy.',
      'Spectacular glacial amphitheater accessible in 7–8 days round trip from Kathmandu.'
    ],
    thingsToDo: [
      'Trek along the rushing Langtang Khola river gorge',
      'Taste fresh yak cheese at the historic Kyanjin Gompa dairy',
      'Day hike to Kyanjin Ri (4,773m) for sweeping Langtang Lirung glacier views',
      'Combine with sacred high-altitude Gosainkunda Lakes (extra 4 days)'
    ],
    imageUrl: NEPAL_IMAGES.everest,
    gallery: [NEPAL_IMAGES.everest, NEPAL_IMAGES.rara],
    lat: 28.2140,
    lng: 85.5665,
    elevationM: 3870,
    climate: 'Alpine / Cold',
    budgetTier: 'budget',
    minDailyNpr: 3600,
    maxDailyNpr: 9500,
    recommendedDays: 7,
    visitDurationLabel: '6–8 days',
    difficulty: 'Moderate',
    accessibilityNotes: 'Gradual valley climb with solid stone trails; acclimatization stop at Langtang Village or Kyanjin recommended.',
    travelRequirements: ['Langtang National Park Permit (NPR 3,000)', 'Check current guide requirement with Nepal Tourism Board'],
    bestMonths: ['Mar', 'Apr', 'May', 'Oct', 'Nov', 'Dec'],
    seasonalGuidance: {
      spring: 'Mild days, snow patches above 4,000m, rhododendrons below Lama Hotel.',
      monsoon: 'Landslide-prone access road to Syabrubesi; misty trails.',
      autumn: 'Crisp dry weather, clear glaciers, cold sub-zero nights at Kyanjin.',
      winter: 'Snow-covered upper valley; peaceful and cold (-8°C nights).'
    },
    howToReach: '6–8 hours north from Kathmandu (Machhapokhari) to Syabrubesi by shared jeep or bus.',
    roadAndTransportNotes: 'Pasang Lhamu Highway between Betrawati and Dhunche is narrow and winding; hire an experienced 4WD driver.',
    safetyNotes: 'Monitor snow/avalanche advisories in winter and pace ascent carefully above 3,400m.',
    tags: ['mountains', 'snow-cold', 'trekking', 'nature', 'waterfalls', 'culture', 'spiritual', 'budget', 'photography'],
    nearbySlugs: ['kathmandu-bhaktapur-valley', 'nagarkot-dhulikhel'],
    rating: 4.8,
    popularityScore: 87,
    featured: false,
    entryFeeNprForeign: 3000,
    entryFeeNote: 'Langtang National Park entry fee NPR 3,000 at Dhunche checkpoint.',
    sourceName: 'Langtang National Park Office',
    lastVerifiedAt: '2026-10-05',
    faqs: [
      { question: 'Why choose Langtang over Everest Base Camp?', answer: 'Langtang needs no domestic flight, costs significantly less, takes 7 days instead of 12+, and has quieter trails.' }
    ]
  },
  {
    id: 'dest-lumbini',
    slug: 'lumbini-sacred-garden',
    name: 'Lumbini Sacred Garden',
    region: 'Lumbini Province (Rupandehi)',
    category: 'Spiritual & UNESCO Heritage',
    shortDescription: 'Birthplace of Siddhartha Gautama (Lord Buddha), featuring the serene Maya Devi Temple, Ashoka Pillar, and international monastic zone.',
    description: 'A vast, quiet park in Nepal’s southern plains, Lumbini is one of the world’s foremost spiritual and archaeological destinations. At its heart stands the Maya Devi Temple and the 249 BCE Ashoka Pillar, surrounded by peaceful canals, crane sanctuaries, and monasteries built by Buddhist communities from over 25 nations.',
    whyVisit: [
      'UNESCO World Heritage pilgrimage site with profound historical significance.',
      'Peaceful cycling and walking paths across tranquil monastic gardens.',
      'Easy gateway via Gautam Buddha International Airport (Bhairahawa).'
    ],
    thingsToDo: [
      'Visit Maya Devi Temple, the Sacred Pond (Puskarini), and Ashoka Pillar at dawn',
      'Rent a bicycle or electric tuk-tuk to explore the East and West Monastic Zones',
      'Walk quietly along the Eternal Peace Flame canal to the World Peace Pagoda',
      'Spot Sarus cranes in the adjacent Lumbini Crane Sanctuary'
    ],
    imageUrl: NEPAL_IMAGES.kathmandu,
    gallery: [NEPAL_IMAGES.kathmandu, NEPAL_IMAGES.chitwan],
    lat: 27.4698,
    lng: 83.2757,
    elevationM: 150,
    climate: 'Subtropical',
    budgetTier: 'budget',
    minDailyNpr: 2800,
    maxDailyNpr: 11000,
    recommendedDays: 2,
    visitDurationLabel: '1–2 days',
    difficulty: 'Easy',
    accessibilityNotes: 'Flat wide paved pathways across the Sacred Garden and Monastic Zone; electric rickshaws make it highly accessible for seniors and families.',
    travelRequirements: ['Modest attire (covered shoulders and knees) inside Maya Devi Temple and monasteries'],
    bestMonths: ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
    seasonalGuidance: {
      spring: 'Warm by March, intensely hot (38–42°C) in May.',
      monsoon: 'Humid with heavy tropical showers.',
      autumn: 'Comfortable warm weather and clear sunsets.',
      winter: 'Mild sunny afternoons (18–22°C) with morning Terai fog.'
    },
    howToReach: '35-minute flight from Kathmandu to Gautam Buddha Airport (BWA, Bhairahawa) + 30-minute taxi to Lumbini, or 4 hours overland from Chitwan.',
    roadAndTransportNotes: 'Smooth lowland roads connect Bhairahawa, Butwal, and Lumbini; winter morning fog can delay early flights.',
    safetyNotes: 'Carry water and sun hats when touring the expansive monastic grounds midday.',
    tags: ['spiritual', 'temples', 'history', 'culture', 'relaxation', 'family-friendly', 'budget', 'photography'],
    nearbySlugs: ['chitwan-national-park', 'pokhara-phewa-lake'],
    rating: 4.6,
    popularityScore: 85,
    featured: false,
    entryFeeNprForeign: 700,
    entryFeeNote: 'Maya Devi Temple archaeological zone fee approx. NPR 700 for foreign visitors; Monastic Zone is free.',
    sourceName: 'Lumbini Development Trust',
    lastVerifiedAt: '2026-10-08',
    faqs: [
      { question: 'How much time is needed to see Lumbini?', answer: 'One full day (with an overnight stay) lets you enjoy sunrise at Maya Devi Temple and visit the monasteries without rushing.' }
    ]
  },
  {
    id: 'dest-nagarkot',
    slug: 'nagarkot-dhulikhel',
    name: 'Nagarkot & Dhulikhel Ridge',
    region: 'Bagmati Province (Kavre)',
    category: 'Mountain Viewpoints & Retreat',
    shortDescription: 'Peaceful Himalayan ridge-top escapes 1.5 hours from Kathmandu offering sweeping sunrise panoramas from Langtang to Everest.',
    description: 'Perched along the eastern rim of the Kathmandu Valley at ~2,100m, Nagarkot and historic Newari hill town Dhulikhel offer crisp mountain air, forest ridge walks, and sunrise views stretching across five Himalayan ranges—making them ideal for short stays, families, and travelers seeking cool views without trekking.',
    whyVisit: [
      'Broad Himalayan sunrise panorama just 90 minutes from Kathmandu airport.',
      'Gentle forested day hikes connecting Nagarkot, Changu Narayan Temple, and Namo Buddha.',
      'Cool pine-scented climate and boutique mountain-view resorts.'
    ],
    thingsToDo: [
      'Watch sunrise over Langtang, Dorje Lakpa, and distant Everest on clear mornings',
      'Hike the scenic 3.5-hour downhill trail from Nagarkot to UNESCO Changu Narayan Temple',
      'Explore Dhulikhel’s old Newari town and hike up to Kali Temple and Namo Buddha Monastery'
    ],
    imageUrl: NEPAL_IMAGES.pokhara,
    gallery: [NEPAL_IMAGES.pokhara, NEPAL_IMAGES.kathmandu],
    lat: 27.7174,
    lng: 85.5200,
    elevationM: 2175,
    climate: 'Temperate',
    budgetTier: 'mid-range',
    minDailyNpr: 4000,
    maxDailyNpr: 16000,
    recommendedDays: 2,
    visitDurationLabel: '1–2 days',
    difficulty: 'Easy',
    accessibilityNotes: 'Direct paved road access to ridge hotels; ideal for travelers unable to trek at high altitude.',
    travelRequirements: ['No trekking permits required; small municipal road entry fee (~NPR 300–400 foreign)'],
    bestMonths: ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
    seasonalGuidance: {
      spring: 'Mild days; early morning gives best chance of clear peaks before afternoon haze.',
      monsoon: 'Cloud-wrapped atmospheric ridges; mountain views rarely clear.',
      autumn: 'Best visibility of the year with cool crisp dawn air.',
      winter: 'Chilly mornings (2–5°C) with sharp snow-capped ridge views.'
    },
    howToReach: '1.25–1.75 hour private car or taxi east from Kathmandu via Bhaktapur.',
    roadAndTransportNotes: 'The Bhaktapur–Nagarkot road is paved; steep bends require cautious evening driving in fog.',
    safetyNotes: 'Pack warm layers for 5:30 AM sunrise viewing even in October or March.',
    tags: ['mountains', 'nature', 'relaxation', 'luxury', 'family-friendly', 'photography', 'spiritual', 'culture'],
    nearbySlugs: ['kathmandu-bhaktapur-valley', 'langtang-valley'],
    rating: 4.5,
    popularityScore: 86,
    featured: false,
    entryFeeNprForeign: 400,
    entryFeeNote: 'Nagarkot municipal viewpoint/entry fee approx. NPR 400 for foreign visitors.',
    sourceName: 'Local Municipal & Regional Field Check',
    lastVerifiedAt: '2026-10-02',
    faqs: [
      { question: 'Can you see Everest from Nagarkot?', answer: 'On crystal-clear autumn and winter mornings, the distant pyramid of Mount Everest is visible on the far eastern horizon alongside closer Langtang peaks.' }
    ]
  },
  {
    id: 'dest-bandipur',
    slug: 'bandipur-hilltop',
    name: 'Bandipur Heritage Hilltop',
    region: 'Gandaki Province (Tanahun)',
    category: 'Historic Hill Town',
    shortDescription: 'Car-free 18th-century Newari hilltop bazaar midway between Kathmandu and Pokhara with terracotta facades and Annapurna views.',
    description: 'Perched at 1,030m above the Marsyangdi Valley, Bandipur feels frozen in an unhurried era. Its pedestrian-only stone main street is lined with restored timber-carved merchant homes, quiet cafes, and sunset lookouts over Manaslu and the Annapurna massif—making it the finest overnight break between Kathmandu and Pokhara.',
    whyVisit: [
      'Completely pedestrian historic main bazaar with zero honking traffic.',
      'Restored Newari boutique heritage inns and warm community homestays.',
      'Convenient 20-minute detour up from Dumre on the Kathmandu–Pokhara highway.'
    ],
    thingsToDo: [
      'Stroll the car-free stone bazaar and relax over coffee on Tundikhel ridge',
      'Hike 45 minutes up to Thani Mai Temple for sunrise views of Dhaulagiri and Manaslu',
      'Explore Siddha Gufa, one of Nepal’s largest limestone caves (with local guide)',
      'Visit traditional Magar village of Ramkot on a gentle half-day ridge walk'
    ],
    imageUrl: NEPAL_IMAGES.kathmandu,
    gallery: [NEPAL_IMAGES.kathmandu, NEPAL_IMAGES.pokhara],
    lat: 27.9378,
    lng: 84.4190,
    elevationM: 1030,
    climate: 'Temperate',
    budgetTier: 'budget',
    minDailyNpr: 3000,
    maxDailyNpr: 10500,
    recommendedDays: 2,
    visitDurationLabel: '1–2 days',
    difficulty: 'Easy',
    accessibilityNotes: 'Flat paved pedestrian main street; short hill climbs to viewpoints.',
    travelRequirements: ['No permits required'],
    bestMonths: ['Sep', 'Oct', 'Nov', 'Feb', 'Mar', 'Apr'],
    seasonalGuidance: {
      spring: 'Warm sunny afternoons and clear early-morning views.',
      monsoon: 'Dramatic valley mist drifting over the stone rooftops.',
      autumn: 'Ideal dry climate (18–24°C) and crisp Manaslu skyline.',
      winter: 'Cool evenings (6–9°C), sunny terrace lunches.'
    },
    howToReach: '3 hours west of Pokhara or 4.5 hours west of Kathmandu to Dumre, then 20 minutes uphill by taxi or local bus.',
    roadAndTransportNotes: 'Vehicles park just outside the pedestrian bazaar gate. Cable car from Highway base also operates seasonally.',
    safetyNotes: 'Use a licensed local guide and headlamp when entering Siddha Gufa limestone cave.',
    tags: ['culture', 'history', 'relaxation', 'mountains', 'food', 'photography', 'local-experiences', 'family-friendly', 'budget'],
    nearbySlugs: ['pokhara-phewa-lake', 'chitwan-national-park'],
    rating: 4.7,
    popularityScore: 83,
    featured: false,
    entryFeeNprForeign: 0,
    entryFeeNote: 'Town entry is free; Siddha Gufa cave entry approx. NPR 200.',
    sourceName: 'Bandipur Tourism Development Committee',
    lastVerifiedAt: '2026-10-04',
    faqs: [
      { question: 'Should I visit Bandipur on the way from Kathmandu to Pokhara?', answer: 'Yes—breaking the 7-hour highway journey with one night in Bandipur turns a tiring transit day into a trip highlight.' }
    ]
  },
  {
    id: 'dest-ilam',
    slug: 'ilam-tea-gardens',
    name: 'Ilam Tea Gardens & Shree Antu',
    region: 'Koshi Province (Eastern Hills)',
    category: 'Tea Hills & Slow Travel',
    shortDescription: 'Emerald terraced tea estates, misty cedar ridges, organic cheese dairies, and eastern sunrise views of Kanchenjunga.',
    description: 'Set in Nepal’s lush eastern hills bordering Darjeeling, Ilam is celebrated for its undulating organic tea gardens (Kanyam and Ilam Bazaar), cool misty air, community homestays, and golden dawn panoramas over Mount Kanchenjunga from Shree Antu Danda.',
    whyVisit: [
      'Sweeping green tea plantations and authentic artisanal Orthodox tea tastings.',
      'Welcoming Limbu, Rai, and Lepcha homestays with farm-fresh eastern cuisine.',
      'Peaceful off-the-beaten-path hills with dramatic Kanchenjunga sunrises.'
    ],
    thingsToDo: [
      'Walk the manicured emerald tea rows of Kanyam and historic Ilam Tea Estate',
      'Watch sunrise over Kanchenjunga and the eastern plains from Shree Antu Danda',
      'Visit Mai Pokhari wetland sanctuary and sacred nine-cornered forest pond',
      'Sample local chhurpi, cardamom sweets, and first-flush orthodox Himalayan tea'
    ],
    imageUrl: NEPAL_IMAGES.rara,
    gallery: [NEPAL_IMAGES.rara, NEPAL_IMAGES.pokhara],
    lat: 26.9094,
    lng: 87.9282,
    elevationM: 1600,
    climate: 'Temperate',
    budgetTier: 'budget',
    minDailyNpr: 2800,
    maxDailyNpr: 8500,
    recommendedDays: 3,
    visitDurationLabel: '2–4 days',
    difficulty: 'Easy',
    accessibilityNotes: 'Good hill highway access to Kanyam and Ilam Bazaar; gentle walks through tea slopes.',
    travelRequirements: ['No trekking permit required'],
    bestMonths: ['Feb', 'Mar', 'Apr', 'Oct', 'Nov', 'Dec'],
    seasonalGuidance: {
      spring: 'First-flush tea harvest season (Mar–Apr) with cool misty mornings.',
      monsoon: 'Very misty and lush; frequent rain showers.',
      autumn: 'Clear Kanchenjunga sunrises from Shree Antu and comfortable days.',
      winter: 'Crisp cool hill climate (5–16°C); cozy homestay evenings.'
    },
    howToReach: '45-minute flight from Kathmandu to Bhadrapur (BDP), then 2–2.5 hours uphill by jeep/car along the Mechi Highway to Kanyam and Ilam.',
    roadAndTransportNotes: 'Mechi Highway is paved and scenic with misty curves—daytime travel is recommended.',
    safetyNotes: 'Carry light rainwear year-round as eastern hill mist can roll in quickly.',
    tags: ['nature', 'relaxation', 'food', 'local-experiences', 'photography', 'culture', 'mountains', 'family-friendly', 'budget'],
    nearbySlugs: ['everest-khumbu-namche'],
    rating: 4.6,
    popularityScore: 79,
    featured: false,
    entryFeeNprForeign: 0,
    entryFeeNote: 'Tea gardens and viewpoints are mostly free or carry nominal local parking/viewpoint fees (NPR 50–100).',
    sourceName: 'Koshi Tourism Board & Local Field Notes',
    lastVerifiedAt: '2026-09-25',
    faqs: [
      { question: 'When is the best time to see tea plucking in Ilam?', answer: 'First flush begins in late March through April, with second flush in May–June and autumn flush in October.' }
    ]
  },
];

export const SEED_BUSINESSES: BusinessRecord[] = [
  {
    id: 'biz-phewa-heritage',
    ownerId: 'seed-owner-1',
    name: 'Phewa Horizon Boutique Hotel',
    category: 'Hotel',
    region: 'Gandaki Province',
    destinationSlug: 'pokhara-phewa-lake',
    description: 'Quiet lakeside boutique property set back two minutes from the Phewa promenade, featuring Annapurna-facing balconies, solar hot water, and organic breakfast.',
    priceRange: 'mid-range',
    minPriceNpr: 6500,
    maxPriceNpr: 13500,
    contactPhone: '+977-61-462810',
    whatsapp: '+9779856011223',
    bookingUrl: 'https://example.com/phewa-horizon',
    bookingInstructions: 'Direct enquiry via phone, WhatsApp, or website. No online payment taken on this platform.',
    openingHours: '24/7 Front Desk (Check-in 14:00, Check-out 12:00)',
    facilities: ['Annapurna View Terrace', 'High-Speed Wi-Fi', 'Airport Pickup', 'Luggage Storage for Trekkers'],
    services: ['Lakefront Rooms', 'Private Sarangkot Sunrise Transfers', 'Laundry Service'],
    lat: 28.2118,
    lng: 83.9575,
    imageUrl: NEPAL_IMAGES.pokhara,
    availabilityNote: 'High occupancy Oct–Nov & Mar–Apr; enquire 2 weeks ahead.',
    verificationStatus: 'verified',
    isVerified: true,
    rating: 4.8,
    reviewCount: 42,
    viewCount: 318,
    enquiryCount: 27,
    lastUpdatedLabel: 'Oct 2026',
  },
  {
    id: 'biz-bhaktapur-courtyard',
    ownerId: 'seed-owner-2',
    name: 'Nyatapola Heritage Courtyard Inn',
    category: 'Guesthouse',
    region: 'Bagmati Province',
    destinationSlug: 'kathmandu-bhaktapur-valley',
    description: 'Restored 19th-century Newari brick residence steps from Taumadhi Square with carved wooden windows, quiet courtyard dining, and rooftop views over Bhaktapur.',
    priceRange: 'mid-range',
    minPriceNpr: 4800,
    maxPriceNpr: 9500,
    contactPhone: '+977-1-6614209',
    whatsapp: '+9779841223344',
    bookingUrl: 'https://example.com/nyatapola-inn',
    bookingInstructions: 'Message via WhatsApp or submit a direct enquiry for room availability.',
    openingHours: '06:30 – 22:00 Reception',
    facilities: ['Heritage Courtyard', 'Rooftop Terrace', 'Complimentary Breakfast', 'Wi-Fi'],
    services: ['Guided Heritage Walks', 'Pottery Workshop Booking', 'Airport Drop-off'],
    lat: 27.6716,
    lng: 85.4292,
    imageUrl: NEPAL_IMAGES.kathmandu,
    availabilityNote: 'Rooms usually available midweek; weekends fill fast in festival season.',
    verificationStatus: 'verified',
    isVerified: true,
    rating: 4.9,
    reviewCount: 56,
    viewCount: 410,
    enquiryCount: 39,
    lastUpdatedLabel: 'Oct 2026',
  },
  {
    id: 'biz-khumbu-sherpa-treks',
    ownerId: 'seed-owner-3',
    name: 'Himalayan Trailcraft Trekking & Guides',
    category: 'Trekking Agency',
    region: 'Koshi Province (Solukhumbu)',
    destinationSlug: 'everest-khumbu-namche',
    description: 'TAAN-registered local trekking agency staffed by certified Sherpa and Tamang guides, prioritizing safe acclimatization schedules, fair porter wages, and pulse-oximeter monitoring.',
    priceRange: 'mid-range',
    minPriceNpr: 4500,
    maxPriceNpr: 12000,
    contactPhone: '+977-1-4429104',
    whatsapp: '+9779851099881',
    bookingUrl: 'https://example.com/himalayan-trailcraft',
    bookingInstructions: 'Share your dates and group size via enquiry or WhatsApp for a detailed written cost sheet.',
    openingHours: '08:00 – 20:00 NPT Daily',
    facilities: ['Permit Processing', 'Gear Rental Guidance', 'Emergency Satellite Comms'],
    services: ['Licensed English-Speaking Guides', 'Porter Support', 'Custom EBC, Langtang & Annapurna Treks'],
    lat: 27.7154,
    lng: 85.3123,
    imageUrl: NEPAL_IMAGES.everest,
    availabilityNote: 'Accepting Spring and Autumn trek inquiries.',
    verificationStatus: 'verified',
    isVerified: true,
    rating: 4.9,
    reviewCount: 68,
    viewCount: 512,
    enquiryCount: 64,
    lastUpdatedLabel: 'Oct 2026',
  },
  {
    id: 'biz-rapti-eco-lodge',
    ownerId: 'seed-owner-4',
    name: 'Rapti Riverbank Eco Resort',
    category: 'Resort',
    region: 'Bagmati / Gandaki Terai',
    destinationSlug: 'chitwan-national-park',
    description: 'Low-impact timber-and-thatch eco-lodge overlooking the Rapti floodplain with resident naturalists, ethical wildlife viewing, and locally sourced Tharu cuisine.',
    priceRange: 'premium',
    minPriceNpr: 11500,
    maxPriceNpr: 24000,
    contactPhone: '+977-56-580312',
    whatsapp: '+9779855066778',
    bookingUrl: 'https://example.com/rapti-eco',
    bookingInstructions: 'Enquire directly for 2-night/3-day full-board safari packages.',
    openingHours: '24/7 Reception',
    facilities: ['Riverfront Veranda', 'Organic Garden Kitchen', 'Binocular Loan', 'Family Cottages'],
    services: ['Private Jeep Safari', 'Sunrise Canoe Trips', 'Tharu Village Cycling'],
    lat: 27.5752,
    lng: 84.4926,
    imageUrl: NEPAL_IMAGES.chitwan,
    availabilityNote: 'Open year-round; core jeep safaris run Oct–mid-June.',
    verificationStatus: 'verified',
    isVerified: true,
    rating: 4.8,
    reviewCount: 34,
    viewCount: 289,
    enquiryCount: 31,
    lastUpdatedLabel: 'Oct 2026',
  },
  {
    id: 'biz-marpha-orchard-kitchen',
    ownerId: 'seed-owner-5',
    name: 'Marpha Stone Hearth & Thakali Kitchen',
    category: 'Restaurant',
    region: 'Gandaki Province (Mustang)',
    destinationSlug: 'mustang-valley',
    description: 'Family-run Thakali kitchen inside Marpha’s whitewashed village serving buckwheat dhido, locally grown apple pie, seabuckthorn juice, and hot mountain ginger tea.',
    priceRange: 'budget',
    minPriceNpr: 550,
    maxPriceNpr: 1800,
    contactPhone: '+977-69-440118',
    whatsapp: '+9779847654321',
    bookingUrl: '',
    bookingInstructions: 'Walk-in dining welcome; call ahead for groups of 8 or more.',
    openingHours: '07:00 – 21:00 Daily',
    facilities: ['Wood-Fired Hearth', 'Sun Courtyard', 'Vegetarian & Vegan Friendly'],
    services: ['Traditional Thakali Thali', 'Fresh Apple Pie', 'Packed Trail Lunches'],
    lat: 28.7525,
    lng: 83.6869,
    imageUrl: NEPAL_IMAGES.mustang,
    availabilityNote: 'Open March through December.',
    verificationStatus: 'verified',
    isVerified: true,
    rating: 4.7,
    reviewCount: 49,
    viewCount: 245,
    enquiryCount: 18,
    lastUpdatedLabel: 'Oct 2026',
  },
  {
    id: 'biz-highland-4wd-transport',
    ownerId: 'seed-owner-6',
    name: 'Annapurna Overland 4WD & Transfers',
    category: 'Transport Provider',
    region: 'Gandaki Province',
    destinationSlug: 'pokhara-phewa-lake',
    description: 'Experienced mountain drivers operating 4WD Scorpio jeeps and HiAce vans across Pokhara, Kathmandu, Chitwan, Bandipur, Jomsom, and Syabrubesi trailheads.',
    priceRange: 'mid-range',
    minPriceNpr: 6000,
    maxPriceNpr: 22000,
    contactPhone: '+977-9856022441',
    whatsapp: '+9779856022441',
    bookingUrl: '',
    bookingInstructions: 'Confirm route, date, and luggage count via phone/WhatsApp at least 24 hours prior.',
    openingHours: '05:30 – 21:00 Dispatch',
    facilities: ['4WD Mountain Fleet', 'Air-Conditioned Vans', 'Roof Racks for Trekking Packs'],
    services: ['Intercity Private Transfers', 'Mustang 4WD Charters', 'Trailhead Pickups'],
    lat: 28.2090,
    lng: 83.9630,
    imageUrl: NEPAL_IMAGES.mustang,
    availabilityNote: 'Daily departures; confirm highway conditions before early starts.',
    verificationStatus: 'verified',
    isVerified: true,
    rating: 4.6,
    reviewCount: 29,
    viewCount: 198,
    enquiryCount: 25,
    lastUpdatedLabel: 'Oct 2026',
  },
  {
    id: 'biz-rara-pine-homestay',
    ownerId: 'seed-owner-7',
    name: 'Murma Alpine Community Homestay',
    category: 'Local Experience',
    region: 'Karnali Province (Mugu)',
    destinationSlug: 'rara-lake-mugu',
    description: 'Community-hosted stone and timber mountain homestay in Murma village overlooking Rara Lake, serving organic buckwheat rotis, local beans, and guided walks to Murma Top.',
    priceRange: 'budget',
    minPriceNpr: 1800,
    maxPriceNpr: 3500,
    contactPhone: '+977-9868311002',
    whatsapp: '',
    bookingUrl: '',
    bookingInstructions: 'Call ahead when in Nepalgunj due to intermittent mountain network coverage.',
    openingHours: '06:00 – 21:00',
    facilities: ['Home-Cooked Organic Meals', 'Solar Lighting', 'Local Trail Guidance'],
    services: ['Warm Family Hospitality', 'Murma Top Sunrise Guide', 'Pack Horse Arrangement'],
    lat: 29.5170,
    lng: 82.0840,
    imageUrl: NEPAL_IMAGES.rara,
    availabilityNote: 'Unverified community listing — confirm directly before arrival.',
    verificationStatus: 'pending',
    isVerified: false,
    rating: 4.5,
    reviewCount: 11,
    viewCount: 94,
    enquiryCount: 9,
    lastUpdatedLabel: 'Sep 2026',
  },
];

export const SEED_REPORTS: ReportRecord[] = [
  {
    id: 'rep-prithvi-roadwork',
    reporterId: 'seed-admin',
    reporterType: 'admin',
    category: 'road_blockage',
    targetSlug: 'pokhara-phewa-lake',
    locationName: 'Prithvi Highway (Mugling–Pokhara Section)',
    description: 'Intermittent 30–60 minute single-lane delays due to ongoing highway expansion near Dumre and Damauli. Expect 7–8.5 hours total drive time from Kathmandu to Pokhara.',
    status: 'verified',
    confidence: 'verified_official',
    adminNotes: 'Confirmed with local transport operators. Plan buffer time or consider domestic flight.',
    expiresAt: '2026-12-30',
    createdAtIso: '2026-11-28T06:00:00Z',
  },
  {
    id: 'rep-lukla-weather',
    reporterId: 'seed-admin',
    reporterType: 'admin',
    category: 'unsafe_conditions',
    targetSlug: 'everest-khumbu-namche',
    locationName: 'Lukla Flight Corridor (Ramechhap–Lukla)',
    description: 'Early morning valley fog can delay flights by 1–3 hours. Keep at least 2 buffer days before international departures from Kathmandu.',
    status: 'verified',
    confidence: 'community',
    adminNotes: 'Standard seasonal advisory for Khumbu travelers.',
    expiresAt: '2026-12-20',
    createdAtIso: '2026-11-25T08:30:00Z',
  },
  {
    id: 'rep-mustang-wind',
    reporterId: 'seed-admin',
    reporterType: 'admin',
    category: 'unsafe_conditions',
    targetSlug: 'mustang-valley',
    locationName: 'Kali Gandaki Valley (Jomsom–Kagbeni)',
    description: 'Strong afternoon katabatic winds typically build after 11:30 AM. Complete morning trail walks and flights early in the day.',
    status: 'verified',
    confidence: 'verified_official',
    adminNotes: 'Consistent trans-Himalayan valley wind pattern.',
    expiresAt: '2026-12-31',
    createdAtIso: '2026-11-20T09:15:00Z',
  },
];

export const SEED_REVIEWS: ReviewRecord[] = [
  {
    id: 'rev-1',
    authorId: 'seed-user-1',
    authorName: 'Aarav Shrestha',
    targetType: 'destination',
    targetId: 'pokhara-phewa-lake',
    rating: 5,
    title: 'Clear dawn reflections over Phewa Lake',
    body: 'Woke up at 5:30 AM for Sarangkot sunrise and rowed across Phewa Lake afterward. Lakeside is calm and easy to navigate even for first-time visitors.',
    visitMonth: 'October 2026',
    moderationStatus: 'approved',
    businessResponse: '',
    createdAtIso: '2026-10-22T10:00:00Z',
  },
  {
    id: 'rev-2',
    authorId: 'seed-user-2',
    authorName: 'Hannah Meyer',
    targetType: 'destination',
    targetId: 'kathmandu-bhaktapur-valley',
    rating: 5,
    title: 'Stay overnight inside Bhaktapur',
    body: 'Staying one night in Bhaktapur was our favorite decision. Early morning pottery square and fresh Juju Dhau yogurt felt deeply authentic and peaceful.',
    visitMonth: 'November 2026',
    moderationStatus: 'approved',
    businessResponse: '',
    createdAtIso: '2026-11-08T14:20:00Z',
  },
  {
    id: 'rev-3',
    authorId: 'seed-user-3',
    authorName: 'Daniel Okafor',
    targetType: 'destination',
    targetId: 'ghorepani-poon-hill',
    rating: 5,
    title: 'Perfect 4-day mountain introduction',
    body: 'We had 5 days total from Pokhara and a modest budget. The stone stairs at Ulleri were tough, but sunrise over Dhaulagiri and Annapurna made every step worth it.',
    visitMonth: 'November 2026',
    moderationStatus: 'approved',
    businessResponse: '',
    createdAtIso: '2026-11-15T16:40:00Z',
  },
  {
    id: 'rev-4',
    authorId: 'seed-user-4',
    authorName: 'Maya Gurung',
    targetType: 'business',
    targetId: 'biz-phewa-heritage',
    businessOwnerId: 'seed-owner-1',
    rating: 5,
    title: 'Quiet terrace and helpful trek storage',
    body: 'Left our extra suitcases safely while trekking Poon Hill. Clean rooms, dependable hot water, and warm hospitality.',
    visitMonth: 'October 2026',
    moderationStatus: 'approved',
    businessResponse: 'Thank you Maya! We are delighted our team could help with your trek bags and look forward to welcoming you back to Pokhara.',
    createdAtIso: '2026-10-29T11:10:00Z',
  },
];

// Haversine distance in km for geographic proximity and travel-time estimation
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function estimateIntercityTravelHours(fromSlugOrName: string, toSlug: string, destinations: DestinationRecord[]): { hours: number; method: string; note: string } {
  const dest = destinations.find((d) => d.slug === toSlug);
  const start = destinations.find(
    (d) =>
      d.slug === fromSlugOrName ||
      d.name.toLowerCase().includes(fromSlugOrName.toLowerCase())
  ) || destinations.find((d) => d.slug === 'kathmandu-bhaktapur-valley');

  if (!dest || !start || dest.slug === start.slug) {
    return { hours: 0.5, method: 'Local transfer', note: 'Intra-valley / local movement.' };
  }

  const straightKm = haversineKm(start.lat, start.lng, dest.lat, dest.lng);
  // Mountain road tortuosity factor in Nepal (~1.85x straight-line, avg 32 km/h)
  const roadHours = Math.max(1.5, Math.round(((straightKm * 1.85) / 32) * 2) / 2);

  if (dest.slug === 'everest-khumbu-namche') {
    return { hours: 5.5, method: 'Flight to Lukla (+ Ramechhap transfer in peak season) + trek', note: 'Weather-dependent mountain flight; allow buffer days.' };
  }
  if (dest.slug === 'rara-lake-mugu') {
    return { hours: 6.0, method: 'Connecting domestic flights via Nepalgunj to Talcha + 2.5h walk', note: 'Overland drive takes 2–3 days each way.' };
  }
  if (straightKm > 110) {
    return { hours: roadHours, method: `Overland highway (~${roadHours}h) or ~30 min domestic flight`, note: 'Road times vary with highway maintenance and monsoon weather.' };
  }
  return { hours: roadHours, method: `Private car / tourist bus (~${roadHours}h)`, note: 'Approximate mountain-highway travel duration.' };
}

export function calculateTransparentCostEstimate(params: {
  destinationSlugs: string[];
  days: number;
  travelers: number;
  currency: CurrencyCode;
  includeGuide: boolean;
  startLocation?: string;
  destinations?: DestinationRecord[];
}): CostEstimateResult {
  const catalog = params.destinations && params.destinations.length > 0 ? params.destinations : SEED_DESTINATIONS;
  const days = Math.max(1, Math.min(30, Math.round(params.days || 5)));
  const travelers = Math.max(1, Math.min(20, Math.round(params.travelers || 1)));
  const currency: CurrencyCode = CURRENCY_RATES_PER_1_UNIT_TO_NPR[params.currency] ? params.currency : 'USD';
  const rate = CURRENCY_RATES_PER_1_UNIT_TO_NPR[currency];

  const selectedDests = params.destinationSlugs
    .map((slug) => catalog.find((d) => d.slug === slug))
    .filter((d): d is DestinationRecord => Boolean(d));

  const effectiveDests = selectedDests.length > 0 ? selectedDests : [catalog[0]];
  const totalEntryFeesPerPersonNpr = effectiveDests.reduce((acc, d) => acc + (d.entryFeeNprForeign || 0), 0);

  let totalIntercityHours = 0;
  let prev = params.startLocation || 'kathmandu-bhaktapur-valley';
  for (const d of effectiveDests) {
    totalIntercityHours += estimateIntercityTravelHours(prev, d.slug, catalog).hours;
    prev = d.slug;
  }

  const hasHighTrek = effectiveDests.some((d) => d.category.includes('Trekking') || d.slug === 'mustang-valley');
  const roomsCount = Math.ceil(travelers / 2);

  const buildTier = (
    tier: 'Budget' | 'Mid-range' | 'Premium',
    roomNightNpr: number,
    foodDayPerPersonNpr: number,
    localTransDayPerPersonNpr: number,
    intercityPerLegPerPersonNpr: number,
    activitiesDayPerPersonNpr: number,
    guideDayGroupNpr: number,
    otherPct: number
  ): CostTierBreakdown => {
    const accommodationNpr = roomNightNpr * roomsCount * days;
    const foodNpr = foodDayPerPersonNpr * travelers * days;
    const localTransportNpr = localTransDayPerPersonNpr * travelers * days;
    const intercityTransportNpr = intercityPerLegPerPersonNpr * travelers * Math.max(1, effectiveDests.length);
    const activitiesNpr = activitiesDayPerPersonNpr * travelers * days;
    const guideNpr = params.includeGuide || hasHighTrek ? guideDayGroupNpr * days : 0;
    const entryFeesNpr = totalEntryFeesPerPersonNpr * travelers;
    const subtotal = accommodationNpr + foodNpr + localTransportNpr + intercityTransportNpr + activitiesNpr + guideNpr + entryFeesNpr;
    const otherNpr = Math.round(subtotal * otherPct);
    const totalNpr = subtotal + otherNpr;
    const perPersonNpr = Math.round(totalNpr / travelers);

    return {
      tier,
      accommodationNpr,
      foodNpr,
      localTransportNpr,
      intercityTransportNpr,
      activitiesNpr,
      guideNpr,
      entryFeesNpr,
      otherNpr,
      totalNpr,
      perPersonNpr,
      totalSelectedCurrency: Math.round(totalNpr / rate),
      perPersonSelectedCurrency: Math.round(perPersonNpr / rate),
    };
  };

  const tiers: CostTierBreakdown[] = [
    buildTier('Budget', 2200, 1800, 500, 1800, 600, 3800, 0.08),
    buildTier('Mid-range', 7200, 3400, 1200, 6500, 1800, 5200, 0.1),
    buildTier('Premium', 22000, 6800, 3500, 18500, 4500, 7500, 0.12),
  ];

  return {
    currency,
    exchangeRateFromNpr: rate,
    days,
    travelers,
    destinations: effectiveDests.map((d) => d.name),
    tiers,
    estimatedIntercityHours: Math.round(totalIntercityHours * 10) / 10,
    assumptions: [
      `Double-occupancy room sharing assumed (${roomsCount} room${roomsCount > 1 ? 's' : ''} for ${travelers} traveler${travelers > 1 ? 's' : ''}).`,
      'Permit & heritage entry fees reflect foreign-visitor baseline rates; Nepali & SAARC citizens pay lower official tariffs.',
      'Intercity transport assumes tourist bus (Budget), private vehicle / selective domestic flight (Mid-range), and domestic flights / private 4WD (Premium).',
      `Exchange rate benchmark: 1 ${currency} ≈ NPR ${rate}. Actual bank/card rates fluctuate.`,
    ],
    source: 'Nepal Tourism Board Permit Tariffs + 2026 Regional Field Price Bands',
    lastUpdated: '2026-10-18',
    confidenceLabel: 'Verified Fee + Estimated Daily Bands',
    disclaimer: 'Figures are transparent planning estimates—not guaranteed live supplier quotes. Verify current tariffs directly with providers before booking.',
  };
}

export function searchAndRankDestinations(
  destinations: DestinationRecord[],
  filters: {
    query?: string;
    region?: string;
    category?: string;
    budgetTier?: string;
    climate?: string;
    season?: string;
    interests?: string[];
    maxDays?: number;
    sortBy?: 'relevance' | 'rating' | 'popularity' | 'cost_asc' | 'cost_desc';
    userInterests?: string[];
  }
): Array<DestinationRecord & { matchScore: number; matchReasons: string[] }> {
  const rawQuery = (filters.query || '').trim().toLowerCase();
  const queryTerms = rawQuery
    .split(/[\s,]+/)
    .filter(Boolean)
    .flatMap((word) => [word, ...(ONE_WORD_SYNONYMS[word] || [])]);

  const seasonMonthsMap: Record<string, string[]> = {
    spring: ['Mar', 'Apr', 'May'],
    monsoon: ['Jun', 'Jul', 'Aug'],
    autumn: ['Sep', 'Oct', 'Nov'],
    winter: ['Dec', 'Jan', 'Feb'],
  };

  const results = destinations
    .map((dest) => {
      let score = 0;
      const reasons: string[] = [];

      const searchableText = [
        dest.name,
        dest.region,
        dest.category,
        dest.shortDescription,
        dest.climate,
        dest.budgetTier,
        dest.difficulty,
        ...dest.tags,
      ]
        .join(' ')
        .toLowerCase();

      if (rawQuery) {
        const directMatch = searchableText.includes(rawQuery);
        const expandedHits = queryTerms.filter((t) => searchableText.includes(t));
        if (!directMatch && expandedHits.length === 0) {
          return null;
        }
        if (directMatch) {
          score += 35;
          reasons.push(`Directly matches "${filters.query}"`);
        } else {
          score += Math.min(28, expandedHits.length * 8);
          reasons.push(`Matches related qualities (${Array.from(new Set(expandedHits)).slice(0, 3).join(', ')})`);
        }
      }

      if (filters.region && filters.region !== 'all' && dest.region !== filters.region) {
        return null;
      }

      if (filters.category && filters.category !== 'all' && dest.category !== filters.category) {
        return null;
      }

      if (filters.budgetTier && filters.budgetTier !== 'all' && dest.budgetTier !== filters.budgetTier) {
        return null;
      }

      if (filters.climate && filters.climate !== 'all' && dest.climate !== filters.climate) {
        return null;
      }

      if (filters.season && filters.season !== 'all') {
        const months = seasonMonthsMap[filters.season.toLowerCase()] || [filters.season];
        const hasSeason = dest.bestMonths.some((m) => months.includes(m));
        if (!hasSeason) return null;
        reasons.push(`Recommended in ${filters.season}`);
        score += 12;
      }

      if (filters.maxDays && filters.maxDays > 0 && dest.recommendedDays > filters.maxDays) {
        return null;
      }

      if (filters.interests && filters.interests.length > 0) {
        const matched = filters.interests.filter((interestId) => {
          const opt = INTEREST_OPTIONS.find((o) => o.id === interestId);
          return dest.tags.includes(interestId) || (opt && opt.relatedTags.some((rt) => dest.tags.includes(rt)));
        });
        if (matched.length === 0) return null;
        score += matched.length * 14;
        const labels = matched.map((id) => INTEREST_OPTIONS.find((o) => o.id === id)?.label || id);
        reasons.push(`Matches selected interests: ${labels.slice(0, 3).join(', ')}`);
      }

      if (filters.userInterests && filters.userInterests.length > 0) {
        const profileHits = filters.userInterests.filter((id) => dest.tags.includes(id));
        if (profileHits.length > 0) {
          score += profileHits.length * 10;
          const labels = profileHits.map((id) => INTEREST_OPTIONS.find((o) => o.id === id)?.label || id);
          if (!reasons.some((r) => r.startsWith('Matches selected'))) {
            reasons.push(`Aligned with your profile: ${labels.slice(0, 3).join(', ')}`);
          }
        }
      }

      score += Math.round(dest.rating * 4 + dest.popularityScore * 0.15);

      if (reasons.length === 0) {
        reasons.push(`Top-rated ${dest.category.toLowerCase()} in ${dest.region} (${dest.visitDurationLabel})`);
      }

      return { ...dest, matchScore: score, matchReasons: reasons };
    })
    .filter((item): item is DestinationRecord & { matchScore: number; matchReasons: string[] } => Boolean(item));

  const sortBy = filters.sortBy || 'relevance';
  results.sort((a, b) => {
    if (sortBy === 'rating') return b.rating - a.rating;
    if (sortBy === 'popularity') return b.popularityScore - a.popularityScore;
    if (sortBy === 'cost_asc') return a.minDailyNpr - b.minDailyNpr;
    if (sortBy === 'cost_desc') return b.minDailyNpr - a.minDailyNpr;
    return b.matchScore - a.matchScore;
  });

  return results;
}
